import { createCompany, type Company } from '../domain/company.ts';
import type { CompanyRepository } from './ports.ts';

/** Use cases for the issuing company. */
export function createCompanyService({ companyRepository }: { companyRepository: CompanyRepository }) {
  return {
    getCompany: (): Promise<Company> => companyRepository.get(),
    updateCompany: async (input: unknown): Promise<Company> => companyRepository.save(createCompany(input)),
  };
}

export type CompanyService = ReturnType<typeof createCompanyService>;
