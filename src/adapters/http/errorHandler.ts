import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ConflictError, NotFoundError, ValidationError } from '../../domain/errors.ts';

/** Maps domain errors to HTTP status codes. */
// Express recognizes an error handler by its four parameters, so `next` stays even though it's unused.
export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if ((err as { type?: string }).type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON inválido.' });

  let status = 500;
  if (err instanceof NotFoundError) status = 404;
  else if (err instanceof ValidationError) status = 400;
  else if (err instanceof ConflictError) status = 409;

  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? 'Erro interno do servidor.' : (err as Error).message });
};

export const apiNotFound: RequestHandler = (req, res) => {
  res.status(404).json({ error: 'Rota não encontrada.' });
};
