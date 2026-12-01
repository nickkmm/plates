import type { Preview } from "@storybook/nextjs-vite";
import { withThemeByClassName } from "@storybook/addon-themes";
import "../src/styles/globals.css";

const preview: Preview = {
  // The toolbar switches the dark class on <html>, like next-themes does in
  // the app; the page background is the body's bg-background.
  decorators: [
    withThemeByClassName({
      themes: { light: "", dark: "dark" },
      defaultTheme: "light",
    }),
  ],
  parameters: {
    a11y: { test: "error" },
  },
};

export default preview;
