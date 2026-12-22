# Chat appearance kit

Open Chat-Appearance.html in a browser. It runs offline with sample messages. Pick All chats or This chat before editing. Save, then use the gear to reopen settings or the chat name to switch conversations. The demo saves preferences on this browser when local storage is available. The sample messages you type stay in memory.

## Using the kit with Antigravity

- For an existing chat, give Antigravity the contents of Appearance-Only.md and the extracted kit.
- For a new chat, use Article-Chat-With-Themes.md, which also contains the complete chat requirements.
- Use the HTML as a reference. The sample screens, identities and local demo persistence belong outside production.

## Reusable files

- theme.mjs exports the theme defaults, allowed palettes, normalization, color resolution, SVG generation and a DOM mounting helper. The module has no package dependencies.
- chat.css scopes styling to chat components. Add chat-root to the chat shell, chat-timeline to the fixed wallpaper container and chat-message to each bubble. Add outgoing to sent bubbles. Nest the scrolling message list inside the wallpaper container.
- wallpapers includes eight standalone SVGs in the Iris palette. The module recolors them from local geometry. Plain uses the chosen background without an asset.
- fonts includes the local typefaces and their licenses. Use the project's local font loader, retaining the license files.
- Run the module checks with the command below.

```sh
node theme.test.mjs
```

A browser integration can start with this code after importing the CSS. Reapply the resolved theme on preference or system mode changes. Production account storage, API validation and access checks are specified in the prompt and must be implemented in your own repository.

```js
import { clean, mountTheme } from './theme.mjs'

const config = clean({
  mode: 'System',
  theme: 'Pine',
  wall: 'Peaks',
  intensity: 76,
  font: 'Nunito',
  size: 17,
  radius: 18
})
const root = document.querySelector('.chat-root')
const os = matchMedia('(prefers-color-scheme: dark)')
const apply = () => mountTheme(root, config, os.matches)
apply()
os.addEventListener('change', apply)
// When the view is destroyed, remove the listener.
const dispose = () => os.removeEventListener('change', apply)
```
