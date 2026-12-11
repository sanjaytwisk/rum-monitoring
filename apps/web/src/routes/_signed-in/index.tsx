import { createFileRoute } from "@tanstack/react-router";
import { Home } from "../../home/index.ts";

export const Route = createFileRoute("/_signed-in/")({
  component: Home,
});
