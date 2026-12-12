import type { FormPage, PageHeading } from "@formly/shared/types/form-schema";

export function getPageHeading(page: FormPage): PageHeading {
  if (page.header) return page.header;
  if (!page.showHeader) return {};
  return {
    title: page.title,
    description: page.description,
    showDescription: Boolean(page.description?.trim()),
    banner: page.banner,
  };
}
