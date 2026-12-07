// Domain errors. Messages are shown to the user, so they stay in Portuguese.

export class DomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/** Input breaks a business rule or has an invalid format. */
export class ValidationError extends DomainError {}

/** The requested entity does not exist. */
export class NotFoundError extends DomainError {}
