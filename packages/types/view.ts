export type View = Awaited<
  ReturnType<typeof import("../../apps/api/src/school").schoolData>
>;
// JSON transport serializes the database timestamps.
export type Wire<T> = T extends Date
  ? string
  : T extends Array<infer V>
    ? Wire<V>[]
    : T extends object
      ? { [K in keyof T]: Wire<T[K]> }
      : T;
export type Workspace = Wire<View>;
export type Member = Workspace["user"] & { showPasswordReminder: boolean };
