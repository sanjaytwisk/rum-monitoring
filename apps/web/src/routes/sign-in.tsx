import { createFileRoute } from "@tanstack/react-router";
import { SignInForm } from "../sign-in/index.ts";

export const Route = createFileRoute("/sign-in")({
  component: SignInForm,
});
