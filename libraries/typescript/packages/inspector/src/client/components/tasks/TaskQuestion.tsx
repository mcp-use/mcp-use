import { MessageSquareText } from "lucide-react";
import { ElicitationFormFields } from "../elicitation/shared/ElicitationFormFields";
import { useElicitationForm } from "../elicitation/shared/useElicitationForm";
import { Button } from "../ui/button";
import type { TaskInput } from "./TaskRuns";

export function TaskQuestion({ input }: { input: TaskInput }) {
  const form = useElicitationForm(input);
  const request = input.request;
  const url = request.mode === "url" ? request.url : undefined;
  return (
    <section className="space-y-4 rounded-xl border border-amber-500/40 bg-amber-500/5 p-4">
      <h4 className="flex items-center gap-2 text-sm font-medium">
        <MessageSquareText className="size-4 text-amber-600 dark:text-amber-400" />
        {request.message}
      </h4>
      {form.isFormMode ? (
        <ElicitationFormFields
          request={input}
          formData={form.formData}
          onFieldChange={form.setFieldValue}
          idPrefix={input.id}
          testIdPrefix="task-input"
          showOuterLabelForBoolean={false}
        />
      ) : (
        <div className="space-y-2 text-sm">
          {/* Only web links are clickable; the server chooses the scheme. */}
          {url && /^https?:\/\//i.test(url) ? (
            <a
              className="block break-all underline"
              target="_blank"
              rel="noopener noreferrer"
              href={url}
            >
              {url}
            </a>
          ) : (
            <code className="block break-all">{url}</code>
          )}
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.urlCompleted}
              onChange={(e) => form.setUrlCompleted(e.target.checked)}
            />
            I completed the required action
          </label>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          disabled={
            form.isUrlMode
              ? !form.urlCompleted
              : form.getMissingRequiredFields().length > 0
          }
          onClick={() =>
            input.answer(
              form.isFormMode
                ? { action: "accept", content: form.formData }
                : { action: "accept" }
            )
          }
        >
          Accept
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => input.answer({ action: "decline" })}
        >
          Decline
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => input.answer({ action: "cancel" })}
        >
          Cancel input
        </Button>
      </div>
    </section>
  );
}
