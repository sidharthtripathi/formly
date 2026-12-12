import { create } from "zustand";
import { immer } from "zustand/middleware/immer";
import type { FormSchema, FormField, FieldType, PageHeading } from "@formly/shared/types/form-schema";
import { getPageHeading } from "@/lib/forms/page-header";

interface SchemaDelta {
  op: "set_field" | "update_field" | "delete_field" | "set_title" | "set_description" | "add_page";
  field?: FormField;
  fieldId?: string;
  patch?: Partial<FormField>;
  value?: string;
  pageIndex?: number;
}

interface FormStore {
  schema: FormSchema | null;
  history: FormSchema[];
  historyIndex: number;
  selectedFieldId: string | null;
  isGenerating: boolean;
  builderMode: "ai" | "manual";
  pendingAiSnapshot: FormSchema | null;
  streamedFields: FormField[]; // Fields received in real-time during streaming

  loadSchema: (schema: FormSchema, mode: "ai" | "manual") => void;
  setSchema: (schema: FormSchema) => void;
  applyAiSchema: (schema: FormSchema) => void;
  keepAiEdit: () => void;
  undoAiEdit: () => void;
  applyDelta: (delta: SchemaDelta) => void;
  selectField: (fieldId: string | null) => void;
  setMode: (mode: "ai" | "manual") => void;
  switchToManualDueToCredits: () => void;
  undo: () => void;
  redo: () => void;
  setGenerating: (v: boolean) => void;
  addStreamedField: (field: FormField) => void;
  clearStreamedFields: () => void;

  addField: (type: FieldType, pageIndex: number, label: string) => string | undefined;
  updateField: (fieldId: string, patch: Partial<FormField>) => void;
  deleteField: (fieldId: string) => void;
  reorderFields: (pageIndex: number, oldIndex: number, newIndex: number) => void;
  moveFieldToPage: (fieldId: string, targetPageIndex: number) => void;
  addPage: () => void;
  deletePage: (pageIndex: number) => void;
  updatePageHeading: (id: string, patch: Partial<PageHeading>) => void;
  movePage: (id: string, toIndex: number) => void;
}

export const useFormStore = create<FormStore>()(
  immer((set, get) => ({
    schema: null,
    history: [],
    historyIndex: -1,
    selectedFieldId: null,
    isGenerating: false,
    builderMode: "ai",
    pendingAiSnapshot: null,
    streamedFields: [],

    loadSchema: (schema, mode) =>
      set({
        schema, builderMode: mode, history: [], historyIndex: -1,
        selectedFieldId: null, isGenerating: false, pendingAiSnapshot: null, streamedFields: [],
      }),

    applyAiSchema: (nextSchema) =>
      set((state) => {
        if (state.schema && !state.pendingAiSnapshot) {
          state.pendingAiSnapshot = state.schema;
        }
        state.schema = nextSchema;
        state.streamedFields = [];
      }),

    keepAiEdit: () =>
      set((state) => {
        if (state.pendingAiSnapshot) {
          state.history = state.history.slice(0, state.historyIndex + 1);
          state.history.push(state.pendingAiSnapshot);
          if (state.history.length > 20) state.history.shift();
          state.historyIndex = state.history.length - 1;
          state.pendingAiSnapshot = null;
        }
      }),

    undoAiEdit: () =>
      set((state) => {
        if (state.pendingAiSnapshot) {
          state.schema = state.pendingAiSnapshot;
          state.pendingAiSnapshot = null;
        }
      }),

    setSchema: (schema) =>
      set((state) => {
        if (state.schema) {
          state.history = state.history.slice(0, state.historyIndex + 1);
          state.history.push(state.schema);
          if (state.history.length > 20) state.history.shift();
          state.historyIndex = state.history.length - 1;
        }
        state.schema = schema;
        state.streamedFields = []; // Clear streamed fields when complete schema is set
      }),

    applyDelta: (delta) =>
      set((state) => {
        if (!state.schema) return;
        // delta application handled by AI streaming
      }),

    selectField: (fieldId) =>
      set((state) => {
        state.selectedFieldId = fieldId;
      }),

    setMode: (mode) =>
      set((state) => {
        state.builderMode = mode;
      }),

    switchToManualDueToCredits: () =>
      set((state) => {
        state.builderMode = "manual";
      }),

    undo: () =>
      set((state) => {
        if (state.historyIndex >= 0) {
          state.schema = state.history[state.historyIndex];
          state.historyIndex--;
        }
      }),

    redo: () =>
      set((state) => {
        if (state.historyIndex < state.history.length - 1) {
          state.historyIndex++;
          state.schema = state.history[state.historyIndex];
        }
      }),

    setGenerating: (v) =>
      set((state) => {
        state.isGenerating = v;
      }),

    addStreamedField: (field) =>
      set((state) => {
        // Avoid duplicates
        if (!state.streamedFields.find((f) => f.id === field.id)) {
          state.streamedFields.push(field);
        }
      }),

    clearStreamedFields: () =>
      set((state) => {
        state.streamedFields = [];
      }),

    addField: (type, pageIndex, label) => {
      if (!get().schema) return;
      const id = crypto.randomUUID();
      set((state) => {
        if (!state.schema) return;
        // Save current state to history
        if (state.history.length > 0) {
          state.history = state.history.slice(0, state.historyIndex + 1);
        }
        state.history.push(JSON.parse(JSON.stringify(state.schema)));
        if (state.history.length > 20) state.history.shift();
        state.historyIndex = state.history.length - 1;

        const newField: FormField = {
          id,
          type,
          label,
          required: false,
          pageIndex,
          order: state.schema.fields.reduce((max, field) => field.pageIndex === pageIndex ? Math.max(max, field.order) : max, -1) + 1,
        };
        state.schema.fields.push(newField);
        state.selectedFieldId = newField.id;
      });
      return id;
    },

    updateField: (fieldId, patch) =>
      set((state) => {
        if (!state.schema) return;
        // Save current state to history before mutation
        if (state.history.length > 0) {
          state.history = state.history.slice(0, state.historyIndex + 1);
        }
        state.history.push(JSON.parse(JSON.stringify(state.schema)));
        if (state.history.length > 20) state.history.shift();
        state.historyIndex = state.history.length - 1;

        const field = state.schema.fields.find((f) => f.id === fieldId);
        if (field) Object.assign(field, patch);
      }),

    deleteField: (fieldId) =>
      set((state) => {
        if (!state.schema) return;
        // Save current state to history
        if (state.history.length > 0) {
          state.history = state.history.slice(0, state.historyIndex + 1);
        }
        state.history.push(JSON.parse(JSON.stringify(state.schema)));
        if (state.history.length > 20) state.history.shift();
        state.historyIndex = state.history.length - 1;

        state.schema.fields = state.schema.fields.filter((f) => f.id !== fieldId);
        if (state.selectedFieldId === fieldId) state.selectedFieldId = null;
      }),

    reorderFields: (pageIndex, oldIndex, newIndex) =>
      set((state) => {
        if (!state.schema) return;
        const pageFields = state.schema.fields
          .filter((f) => f.pageIndex === pageIndex)
          .sort((a, b) => a.order - b.order);
        const [moved] = pageFields.splice(oldIndex, 1);
        pageFields.splice(newIndex, 0, moved);
        pageFields.forEach((f, i) => {
          const field = state.schema!.fields.find((sf) => sf.id === f.id);
          if (field) field.order = i;
        });
      }),

    moveFieldToPage: (fieldId, targetPageIndex) =>
      set((state) => {
        if (!state.schema) return;
        const field = state.schema.fields.find((f) => f.id === fieldId);
        if (field) {
          field.pageIndex = targetPageIndex;
          field.order = state.schema.fields.filter(
            (f) => f.pageIndex === targetPageIndex
          ).length;
        }
      }),

    addPage: () =>
      set((state) => {
        if (!state.schema) return;
        state.schema.pages.push({
          id: crypto.randomUUID(),
          index: state.schema.pages.reduce((max, page) => Math.max(max, page.index), -1) + 1,
        });
      }),

    deletePage: (pageIndex) =>
      set((state) => {
        if (!state.schema) return;
        state.schema.pages = state.schema.pages.filter((page) => page.index !== pageIndex);
        state.schema.fields = state.schema.fields.filter((field) => field.pageIndex !== pageIndex);
        state.selectedFieldId = null;
      }),

    updatePageHeading: (id, patch) =>
      set((state) => {
        const page = state.schema?.pages.find((item) => item.id === id);
        if (page) page.header = { ...getPageHeading(page), ...patch };
      }),

    movePage: (id, toIndex) =>
      set((state) => {
        const pages = state.schema?.pages;
        if (!pages || toIndex < 0 || toIndex >= pages.length) return;
        const fromIndex = pages.findIndex((page) => page.id === id);
        if (fromIndex < 0 || fromIndex === toIndex) return;
        const [page] = pages.splice(fromIndex, 1);
        pages.splice(toIndex, 0, page);
      }),
  }))
);
