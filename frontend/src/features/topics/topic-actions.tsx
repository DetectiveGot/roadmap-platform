"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  type ReactNode,
  useContext,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/button";
import { useConfirmation } from "@/components/confirmation";
import { isUnconfirmed } from "@/lib/api/errors";
import {
  type Dependency,
  type Topic,
  useDependencies,
  useMoveTopic,
  useReloadRoadmap,
  useTopics,
} from "@/lib/api/topics";
import { NO_TEXT, type TitleText } from "@/lib/title-text";
import { effectsOfMove } from "@/lib/topic-tree";
import {
  ConfirmMoveDialog,
  type MoveChoice,
  MoveTopicDialog,
} from "./move-dialogs";
import { useOpenBranches } from "./open-branches";
import {
  AddTopicDialog,
  DeleteTopicDialog,
  EditTopicDialog,
} from "./topic-dialogs";

type OpenDialog =
  | { type: "add"; parent: Topic | null }
  | { type: "edit"; topic: Topic }
  | { type: "delete"; topic: Topic }
  | { type: "move"; topic: Topic; choice: MoveChoice }
  | { type: "confirm-move"; topic: Topic; parentId: string | null };

const isMoveDialog = (dialog: OpenDialog | null) =>
  dialog?.type === "move" || dialog?.type === "confirm-move";

type TopicActions = {
  /** Without a parent, the topic is added to the top level. */
  add: (parent: Topic | null) => void;
  edit: (topic: Topic) => void;
  remove: (topic: Topic) => void;
  /** Opens "Move to…". */
  move: (topic: Topic) => void;
  /** Moves at once, or asks first if another topic's status would change. */
  drop: (topic: Topic, parentId: string | null) => void;
  movingId: string | undefined;
  /** Its page stays quiet while the browser goes to the overview. */
  deletingId: string | null;
  dependencies: Dependency[] | undefined;
};

const TopicActionsContext = createContext<TopicActions | null>(null);

export function useTopicActions() {
  const actions = useContext(TopicActionsContext);
  if (!actions) {
    throw new Error("useTopicActions needs a TopicActionsProvider around it.");
  }
  return actions;
}

/**
 * Adding, editing, moving and deleting topics. The explorer, the overview and
 * the topic page all start these, so the dialogs live here, above them.
 */
export function TopicActionsProvider({
  roadmapId,
  selectedId,
  onCheckTopics,
  children,
}: {
  roadmapId: string;
  selectedId: string | undefined;
  /** Makes sure the explorer is on screen. */
  onCheckTopics: () => void;
  children: ReactNode;
}) {
  const router = useRouter();
  const confirm = useConfirmation();
  const branches = useOpenBranches();
  const { data: topics } = useTopics(roadmapId);
  const dependencies = useDependencies(roadmapId);
  const move = useMoveTopic(roadmapId);
  const reload = useReloadRoadmap(roadmapId);
  // Set at once, unlike `isPending`, so two quick presses send one move.
  const sending = useRef(false);
  const [openDialog, setDialog] = useState<OpenDialog | null>(null);
  // Dragging needs no dialog, so another one can be open when it fails. This
  // waits until that one closes, so nothing typed there is lost.
  const [failedMove, setFailedMove] = useState<OpenDialog | null>(null);
  const dialog = openDialog ?? failedMove;
  const [draft, setDraft] = useState<{
    parentId: string | null;
    text: TitleText;
  } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // A dialog belongs to the page it was opened on, also when pressing Back.
  const [page, setPage] = useState(selectedId);
  if (page !== selectedId) {
    setPage(selectedId);
    setDialog(null);
    setDeletingId(null);
  }

  function close() {
    if (openDialog) setDialog(null);
    else setFailedMove(null);
  }
  const closeMoveDialog = () =>
    setDialog((open) => (isMoveDialog(open) ? null : open));

  function sendMove(topic: Topic, parentId: string | null) {
    if (sending.current) return;
    sending.current = true;
    const parent = topics?.find(({ id }) => id === parentId);
    move.mutate(
      { topic, parentId },
      {
        onSuccess: () => {
          if (parentId) branches.show(parentId);
          confirm(
            parent
              ? `${topic.title} moved into ${parent.title}`
              : `${topic.title} moved to the top level`,
          );
          closeMoveDialog();
          setFailedMove(null);
        },
        // Also after dragging, so there is a place to explain and try again.
        onError: (error) => {
          closeMoveDialog();
          setFailedMove({
            type: "move",
            topic,
            choice: isUnconfirmed(error) ? parentId : undefined,
          });
        },
        onSettled: () => {
          sending.current = false;
        },
      },
    );
  }

  const actions: TopicActions = {
    add: (parent) => setDialog({ type: "add", parent }),
    edit: (topic) => setDialog({ type: "edit", topic }),
    remove: (topic) => setDialog({ type: "delete", topic }),
    move: (topic) => {
      if (sending.current) return;
      move.reset();
      setDialog({ type: "move", topic, choice: undefined });
    },
    drop: (topic, parentId) => {
      if (!topics || sending.current) return;
      const { newParent, emptied } = effectsOfMove(topics, topic, parentId);
      if (newParent || emptied) {
        setDialog({ type: "confirm-move", topic, parentId });
      } else {
        sendMove(topic, parentId);
      }
    },
    movingId: move.isPending ? move.variables.topic.id : undefined,
    deletingId,
    dependencies: dependencies.data,
  };

  return (
    <TopicActionsContext value={actions}>
      {children}
      {dialog?.type === "add" && (
        <AddTopicDialog
          roadmapId={roadmapId}
          parent={dialog.parent}
          initial={
            draft && draft.parentId === (dialog.parent?.id ?? null)
              ? draft.text
              : NO_TEXT
          }
          onAdded={(title) => {
            if (dialog.parent) branches.show(dialog.parent.id);
            confirm(`${title} added`);
            setDraft(null);
            close();
          }}
          onClose={(keep) => {
            setDraft(
              keep && { parentId: dialog.parent?.id ?? null, text: keep },
            );
            close();
            if (keep) {
              if (dialog.parent) branches.show(dialog.parent.id);
              reload();
              onCheckTopics();
            }
          }}
        />
      )}
      {dialog?.type === "edit" && (
        <EditTopicDialog topic={dialog.topic} onClose={close} />
      )}
      {dialog?.type === "delete" && topics && (
        <DeleteTopicDialog
          topic={dialog.topic}
          topics={topics}
          onDelete={() => setDeletingId(dialog.topic.id)}
          onDeleted={() => {
            confirm(`${dialog.topic.title} deleted`);
            // Not `push`: Back should not lead to a deleted topic.
            router.replace(`/roadmaps/${roadmapId}`);
          }}
          onClose={() => {
            setDeletingId(null);
            close();
          }}
        />
      )}
      {dialog?.type === "move" && topics && (
        <MoveTopicDialog
          topic={dialog.topic}
          topics={topics}
          dependencies={dependencies}
          move={move}
          choice={dialog.choice}
          onChoose={(choice) => {
            setDialog({ ...dialog, choice });
            setFailedMove(null);
          }}
          onMove={(parentId) => sendMove(dialog.topic, parentId)}
          onClose={close}
        />
      )}
      {dialog?.type === "confirm-move" && topics && (
        <ConfirmMoveDialog
          topic={dialog.topic}
          topics={topics}
          parentId={dialog.parentId}
          busy={move.isPending}
          onMove={() => sendMove(dialog.topic, dialog.parentId)}
          onClose={close}
        />
      )}
    </TopicActionsContext>
  );
}

/** For the overview of a roadmap without topics. */
export function AddFirstTopicButton() {
  const { add } = useTopicActions();
  return (
    <Button className="h-11 max-sm:w-full md:h-10" onClick={() => add(null)}>
      Add topic
    </Button>
  );
}
