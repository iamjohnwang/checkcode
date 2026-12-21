import { defineConfig } from "vitepress";

export default defineConfig({
  title: "CheckCode",
  description: "Metric-driven review and refactoring with measurable verification for code written with AI.",
  base: "/checkcode/",
  cleanUrls: true,
  lastUpdated: true,
  themeConfig: {
    nav: [
      { text: "Guide", link: "/guide/getting-started" },
      { text: "Concepts", link: "/concepts/philosophy" },
      { text: "Reference", link: "/reference/cli" },
      { text: "Internals", link: "/internals/architecture" },
    ],
    sidebar: {
      "/guide/": [
        {
          text: "Guide",
          items: [
            { text: "Getting started", link: "/guide/getting-started" },
            { text: "Policy and gate", link: "/guide/policy" },
            { text: "Baselines and diffs", link: "/guide/baselines" },
            { text: "Agent skills", link: "/guide/agent-skills" },
            { text: "CI integration", link: "/guide/ci" },
            { text: "Troubleshooting", link: "/guide/troubleshooting" },
          ],
        },
      ],
      "/concepts/": [
        {
          text: "Concepts",
          items: [
            { text: "Philosophy and limits", link: "/concepts/philosophy" },
            { text: "Metric definitions", link: "/concepts/metrics" },
            { text: "Supported languages", link: "/concepts/languages" },
          ],
        },
      ],
      "/reference/": [
        {
          text: "Reference",
          items: [
            { text: "CLI commands", link: "/reference/cli" },
            { text: "Report schema", link: "/reference/report-schema" },
            { text: "Analyzer adapter contract", link: "/reference/analyzers" },
          ],
        },
      ],
      "/internals/": [
        {
          text: "Internals",
          items: [
            { text: "Architecture", link: "/internals/architecture" },
          ],
        },
      ],
    },
    search: {
      provider: "local",
    },
    socialLinks: [
      { icon: "github", link: "https://github.com/iamjohnwang/checkcode" },
    ],
    editLink: {
      pattern: "https://github.com/iamjohnwang/checkcode/edit/main/docs/:path",
      text: "Edit this page on GitHub",
    },
    footer: {
      message: "Released under the MIT License.",
      copyright: "Copyright (c) 2026 John Wang",
    },
  },
});
