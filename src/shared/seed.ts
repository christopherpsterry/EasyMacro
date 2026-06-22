import { createFolder } from "./factory";
import type { StoredData } from "./types";

export function getDefaultData(): StoredData {
  const folders = [
    createFolder({
      name: "Starter Snippets",
      info: "A few editable examples to show how EasyMacro shortcuts work.",
      snippets: [
        {
          name: "Signature",
          shortcut: "/sig",
          text: "Alex Rivera\nCustomer Operations\nEasyMacro"
        },
        {
          name: "Quick reply",
          shortcut: "/reply",
          text: "Thanks for reaching out. I'll take a look and follow up shortly."
        },
        {
          name: "Status note",
          shortcut: "/status",
          text: "Current status: investigating. Next update will be posted after review."
        }
      ]
    }),
    createFolder({
      name: "Test",
      info: "A tiny folder for confirming shortcut expansion.",
      snippets: [
        {
          name: "Test Snippet",
          shortcut: "/test",
          text: "Test Snippet"
        }
      ]
    })
  ];

  return {
    schemaVersion: 1,
    folders,
    selectedFolderId: folders[1]?.id,
    selectedSnippetId: folders[1]?.snippets[0]?.id
  };
}
