/** What the app for Mac and Windows adds to the window (`desktop/preload.cjs`). In a browser none of it is there. */
export interface Desk { full(): boolean; setFull(v: boolean): void; onFull(f: (v: boolean) => void): void; quit(): void }
export const desk = (): Desk | undefined => (window as any).rangerApp;
