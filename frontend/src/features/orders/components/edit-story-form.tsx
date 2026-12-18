import { type ComponentType, useEffect } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { FULL_ORDER } from "@/features/orders/components/story-fixtures";
import { OrderEditProvider } from "@/features/orders/context/order-edit-context";
import { type EditFieldPath, type OrderEditValues, toEditValues } from "@/features/orders/order-edit-schema";

type EditStoryFormProps = {
  /** The form's values; the full order of the fixtures by default. */
  values?: OrderEditValues;
  /** Messages under these fields, as a refused save leaves them. */
  errors?: [EditFieldPath, string][];
  saving?: boolean;
  /** Renders the story as an item of a list, as a plate row is. */
  inList?: boolean;
};

function EditStoryForm({ values, errors = [], saving = false, inList = false, Story }: EditStoryFormProps & { Story: ComponentType }) {
  const form = useForm<OrderEditValues>({ defaultValues: values ?? toEditValues(FULL_ORDER) });
  const { setError } = form;
  useEffect(() => {
    for (const [path, message] of errors) setError(path, { type: "server", message });
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <FormProvider {...form}>
      <OrderEditProvider formId="story" saving={saving}>
        <div className="flex max-w-md flex-col gap-6 rounded-lg border bg-background p-4">
          {inList ? (
            <ul>
              <Story />
            </ul>
          ) : (
            <Story />
          )}
        </div>
      </OrderEditProvider>
    </FormProvider>
  );
}

/** A decorator: the story inside the order edit form, at the side panel's width. */
export function withEditForm(props: EditStoryFormProps = {}) {
  return function StoryInEditForm(Story: ComponentType) {
    return <EditStoryForm {...props} Story={Story} />;
  };
}
