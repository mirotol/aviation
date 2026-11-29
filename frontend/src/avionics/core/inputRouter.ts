import { BezelEvent } from './bezel';

/** Returns true when the event was handled, which stops it reaching lower layers. */
export type InputHandler = (event: BezelEvent) => boolean;

/**
 * Routes bezel events through a stack of handlers, topmost first.
 *
 * The display's base behaviour (page selection, softkeys, menu keys) sits at the bottom. Whatever
 * is currently on screen (a page, a menu window, a popup) pushes a layer on top while it is open
 * and removes it when it closes.
 */
export class InputRouter {
  private layers: InputHandler[] = [];

  push(handler: InputHandler): () => void {
    this.layers.push(handler);
    return () => {
      const index = this.layers.lastIndexOf(handler);
      if (index >= 0) this.layers.splice(index, 1);
    };
  }

  dispatch(event: BezelEvent): boolean {
    for (let i = this.layers.length - 1; i >= 0; i--) {
      if (this.layers[i](event)) return true;
    }
    return false;
  }
}
