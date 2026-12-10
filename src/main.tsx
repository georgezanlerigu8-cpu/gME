import { render } from 'preact';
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
