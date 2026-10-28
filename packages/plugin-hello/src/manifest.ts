import type {PluginManifest} from "@repo/plugin-contract";
import {HelloPage} from "./hello-page";
import { PLUGIN_ID } from "./id";

export const helloPlugin: PluginManifest = {
  id: PLUGIN_ID,
  name: "Hello",
  version: "1.0.0",
  nav: [{label: "Hello", href: "/hello", order: 10}],
  routes: [
    {
      path: "/hello",
      component: HelloPage,
      requiredPermissions: ["hello.read"],
    },
  ],
};