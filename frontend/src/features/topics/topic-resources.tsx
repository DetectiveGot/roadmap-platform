import { Ellipsis, ExternalLink } from "lucide-react";
import { useRef, useState } from "react";
import { useConfirmation } from "@/components/confirmation";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/menu";
import { type Resource, useResources } from "@/lib/api/resources";
import type { Topic } from "@/lib/api/topics";
import { siteOf } from "@/lib/web-address";
import {
  DetailsSection,
  LoadingLines,
  SectionAction,
  textActionStyles,
} from "./details-section";
import {
  AddResourceDialog,
  DeleteResourceDialog,
  EditResourceDialog,
  type ResourceText,
} from "./resource-dialogs";

type OpenDialog =
  | { type: "add" }
  | { type: "edit"; resource: Resource }
  | { type: "delete"; resource: Resource };

const NO_TEXT: ResourceText = { title: "", url: "" };

/** Links to pages, videos and other material for this topic. */
export function TopicResources({ topic }: { topic: Topic }) {
  const { data: resources, error, refetch } = useResources(topic.id);
  const confirm = useConfirmation();
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  // Kept while the user checks whether an unconfirmed resource was added.
  const [draft, setDraft] = useState<ResourceText | null>(null);
  const close = () => setDialog(null);

  return (
    <DetailsSection
      title="Resources"
      action={
        <SectionAction
          label="Add"
          name="Add resource"
          onPress={() => setDialog({ type: "add" })}
        />
      }
    >
      {resources ? (
        resources.length === 0 ? (
          <p className="text-sm text-sub">No resources yet</p>
        ) : (
          <ul>
            {resources.map((resource) => (
              <ResourceRow
                key={resource.id}
                resource={resource}
                onEdit={() => setDialog({ type: "edit", resource })}
                onDelete={() => setDialog({ type: "delete", resource })}
              />
            ))}
          </ul>
        )
      ) : error ? (
        <>
          <p className="text-sm text-sub">Resources didn’t load.</p>
          <button
            type="button"
            className={textActionStyles}
            onClick={() => refetch()}
          >
            Try again
          </button>
        </>
      ) : (
        <LoadingLines label="Loading…" />
      )}
      {dialog?.type === "add" && (
        <AddResourceDialog
          topicId={topic.id}
          initial={draft ?? NO_TEXT}
          onAdded={() => {
            setDraft(null);
            close();
          }}
          onClose={(keep) => {
            setDraft(keep);
            close();
            if (keep) void refetch();
          }}
        />
      )}
      {dialog?.type === "edit" && (
        <EditResourceDialog resource={dialog.resource} onClose={close} />
      )}
      {dialog?.type === "delete" && (
        <DeleteResourceDialog
          resource={dialog.resource}
          topic={topic}
          onDeleted={() => {
            confirm(`${dialog.resource.title} deleted`);
            close();
          }}
          onClose={close}
        />
      )}
    </DetailsSection>
  );
}

function ResourceRow({
  resource,
  onEdit,
  onDelete,
}: {
  resource: Resource;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const chosen = useRef<(() => void) | null>(null);
  return (
    <li className="relative flex items-center gap-3 py-2">
      <ExternalLink aria-hidden className="size-4 shrink-0 text-muted" />
      <div className="flex min-w-0 flex-1 flex-col">
        <a
          href={resource.url}
          target="_blank"
          rel="noreferrer"
          className="font-medium wrap-anywhere after:absolute after:inset-0 md:text-sm"
        >
          {resource.title}
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
        <span className="truncate text-sm text-muted">
          {siteOf(resource.url)}
        </span>
      </div>
      <Menu>
        {/* `relative` keeps it above the link, which covers the whole row. The
            negative margin keeps the large tap area from taking up space. */}
        <MenuTrigger
          aria-label={`Actions for ${resource.title}`}
          className="relative -m-3 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md -outline-offset-4"
        >
          <Ellipsis aria-hidden className="size-5 sm:size-4" />
        </MenuTrigger>
        <MenuContent
          className="sm:w-70"
          onClosed={() => {
            chosen.current?.();
            chosen.current = null;
          }}
        >
          <MenuItem onSelect={() => (chosen.current = onEdit)}>
            Edit resource
          </MenuItem>
          <MenuItem
            className="text-danger"
            onSelect={() => (chosen.current = onDelete)}
          >
            Delete resource
          </MenuItem>
        </MenuContent>
      </Menu>
    </li>
  );
}
