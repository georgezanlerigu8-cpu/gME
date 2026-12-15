import { render } from 'preact';
// Fonts are bundled with the app (SIL Open Font License), so nothing is fetched from a font server.
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow-condensed/latin-800.css';
import '@fontsource/outfit/latin-400.css';
import '@fontsource/outfit/latin-500.css';
import '@fontsource/outfit/latin-600.css';
import '@fontsource/outfit/latin-700.css';
import { tokenCss } from './design/tokens';
import { springEasing } from './design/spring';
import './design/global.css';
import './ui/ui.css';
import { App } from './ui/App';

const style = document.createElement('style');
const spring = springEasing();
style.textContent = `${tokenCss()}:root{--spring:${spring.easing};--spring-ms:${spring.durationMs}ms;}`;
document.head.prepend(style);

render(<App />, document.getElementById('app')!);
