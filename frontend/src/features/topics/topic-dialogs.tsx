"use client";

import { useRef, useState } from "react";
import { DeleteDialog } from "@/components/delete-dialog";
import { InfoNote } from "@/components/message";
import { STATUS_LABELS } from "@/components/status-icon";
import { TextFormDialog } from "@/components/text-form-dialog";
import { ApiError, errorMessage, isUnconfirmed } from "@/lib/api/errors";
import { useRoadmap } from "@/lib/api/roadmaps";
import {
  type Topic,
  useCreateTopic,
  useDeleteTopic,
  useEditTopic,
  useTopics,
} from "@/lib/api/topics";
import { changedFields, type TitleText } from "@/lib/title-text";
import { descendantsOf, isLeaf, parentLeftEmpty } from "@/lib/topic-tree";

/**
 * `onClose` receives the text to bring back next time. It is `null` unless the
 * user left to check whether the topic was added.
 */
export function AddTopicDialog({
  roadmapId,
  parent,
  initial,
  onAdded,
  onClose,
}: {
  roadmapId: string;
  parent: Topic | null;
  initial: TitleText;
  onAdded: (title: string) => void;
  onClose: (keep: TitleText | null) => void;
}) {
  const { data: roadmap } = useRoadmap(roadmapId);
  const { data: topics } = useTopics(roadmapId);
  const create = useCreateTopic(roadmapId, parent?.id ?? null);
  // Set at once, unlike `isPending`, so two quick presses add one topic.
  const sending = useRef(false);
  const unconfirmed = isUnconfirmed(create.error);
  const action = parent ? "Add subtopic" : "Add topic";
  // The parent as it is now, because it can change while the form is open.
  const current = topics?.find(({ id }) => id === parent?.id);
  return (
    <TextFormDialog
      title={action}
      subtitle={
        parent
          ? `Inside ${parent.title}`
          : `At the top level of ${roadmap?.title ?? "this roadmap"}`
      }
      initial={initial}
      problem={
        create.error && {
          title: unconfirmed
            ? "We couldn’t confirm your topic was added"
            : "We couldn’t add your topic",
          description: unconfirmed
            ? "Your text is still here. Check your topics before trying again."
            : addProblem(create.error),
        }
      }
      submitLabel={unconfirmed ? "Add again" : action}
      closeLabel={unconfirmed ? "Check my topics" : "Cancel"}
      busy={create.isPending}
      onSubmit={(text) => {
        if (sending.current) return;
        sending.current = true;
        create.mutate(text, {
          onSuccess: (topic) => onAdded(topic.title),
          onSettled: () => {
            sending.current = false;
          },
        });
      }}
      onClose={(text) => onClose(unconfirmed ? text : null)}
    >
      {current && isLeaf(current) && (
        <InfoNote title={`${current.title} will become a parent topic`}>
          Its {STATUS_LABELS[current.status]} status will be removed. Its
          progress will come from its subtopics.
        </InfoNote>
      )}
    </TextFormDialog>
  );
}

function addProblem(error: Error) {
  const code = error instanceof ApiError ? error.code : undefined;
  if (code === "HIERARCHY_DEPTH_EXCEEDED") {
    return "Topics can be three levels deep, and the parent has moved since you opened this.";
  }
  if (code === "NOT_FOUND") {
    return "The place you’re adding it to no longer exists. Copy your text before closing this.";
  }
  return errorMessage(error);
}

export function EditTopicDialog({
  topic,
  onClose,
}: {
  topic: Topic;
  onClose: () => void;
}) {
  const edit = useEditTopic(topic);
  const [opened] = useState({
    title: topic.title,
    description: topic.description ?? "",
  });
  const unconfirmed = isUnconfirmed(edit.error);
  return (
    <TextFormDialog
      title="Edit topic"
      initial={opened}
      problem={
        edit.error && {
          title: unconfirmed
            ? "We couldn’t confirm your changes were saved"
            : "We couldn’t save your changes",
          description: unconfirmed
            ? "Your text is still here. Check your connection, then save again."
            : errorMessage(edit.error),
        }
      }
      submitLabel={unconfirmed ? "Save again" : "Save changes"}
      busy={edit.isPending}
      onSubmit={(text) => {
        const changes = changedFields(opened, text, edit.variables);
        if (Object.keys(changes).length === 0) return onClose();
        edit.mutate(changes, { onSuccess: onClose });
      }}
      onClose={onClose}
    />
  );
}

export function DeleteTopicDialog({
  topic,
  topics,
  onDelete,
  onDeleted,
  onClose,
}: {
  topic: Topic;
  topics: Topic[];
  onDelete: () => void;
  onDeleted: () => void;
  onClose: () => void;
}) {
  const remove = useDeleteTopic(topic);
  const count = descendantsOf(topics, topic.id).length;
  const current = topics.find(({ id }) => id === topic.id);
  const emptied = current && parentLeftEmpty(topics, current);
  return (
    <DeleteDialog
      title={topic.title}
      kind="topic"
      // Stays busy after deleting, until the overview replaces this page.
      busy={remove.isPending || remove.isSuccess}
      error={remove.error}
      onDelete={() => {
        onDelete();
        remove.mutate(undefined, { onSuccess: onDeleted });
      }}
      onClose={onClose}
    >
      <p>
        {count === 0
          ? "This permanently deletes the topic, its note, resources and prerequisite links."
          : `This permanently deletes the topic, its ${count === 1 ? "subtopic" : `${count} subtopics`}, and all their notes, resources and prerequisite links.`}{" "}
        You can’t undo this.
      </p>
      {emptied && (
        <InfoNote>
          {emptied.title} has no other subtopics, so its status will become Not
          started.
        </InfoNote>
      )}
    </DeleteDialog>
  );
}
