import { createFileRoute } from "@tanstack/react-router";
import { sitesFn } from "../../site/index.ts";
import { SiteList } from "../../site-list/index.ts";

export const Route = createFileRoute("/_signed-in/")({
  loader: () => sitesFn(),
  component: SiteList,
});
