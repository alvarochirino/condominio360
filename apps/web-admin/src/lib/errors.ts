export const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Ocurrió un error');
