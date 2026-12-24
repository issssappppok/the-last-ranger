/** A script bundled to one string, to be started as a worker from memory. */
declare module 'worker:*' { const code: string; export default code; }
