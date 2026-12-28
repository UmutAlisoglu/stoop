// npm run dev: keeps the dev server of this copy of the repo running (its port depends on the folder, see serve.mjs).
import { serve, url } from './serve.mjs'; await serve(); console.log('serving ' + url); setInterval(() => {}, 1e6);
