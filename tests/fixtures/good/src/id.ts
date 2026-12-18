export const id = () => (typeof crypto.randomUUID === "function" ? crypto.randomUUID() : "x");
