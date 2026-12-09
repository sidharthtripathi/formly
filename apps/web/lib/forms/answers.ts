import type { FormField } from "@formly/shared/types/form-schema";
import {
  getPageJump,
  isFieldVisible,
  isInputField,
  validateCompiledField,
} from "@formly/shared/utils";

export { getPageJump, isFieldVisible, isInputField };

export function validateField(
  field: FormField,
  answers: Record<string, unknown>,
  options?: { maxFileSizeMb?: number; allowBrowserFile?: boolean }
) {
  return validateCompiledField(field, answers, options);
}
