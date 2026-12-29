/** Use stable ordering (including a primary key) and stay below the REST row cap. */
export async function allPages<T>(fetch: (start: number, end: number) =>
  PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const rows: T[] = [];
  for (let start = 0; ; start += 500) {
    const { data, error } = await fetch(start, start + 499);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < 500) return rows;
  }
}
