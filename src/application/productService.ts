import { createProductData, type Product } from '../domain/product.ts';
import { NotFoundError } from '../domain/errors.ts';
import type { ProductRepository } from './ports.ts';

const notFound = () => new NotFoundError('Produto não encontrado.');

/** Use cases for the product catalog. */
export function createProductService({ productRepository }: { productRepository: ProductRepository }) {
  return {
    listProducts: ({ includeInactive = false } = {}): Promise<Product[]> => productRepository.findAll({ includeInactive }),

    async getProduct(id: number): Promise<Product> {
      const product = await productRepository.findById(id);
      if (!product) throw notFound();
      return product;
    },

    createProduct: async (input: unknown): Promise<Product> => productRepository.create(createProductData(input)),

    async updateProduct(id: number, input: unknown): Promise<Product> {
      const data = createProductData(input);
      if (!(await productRepository.findById(id))) throw notFound();
      return productRepository.update(id, data);
    },

    /** Soft delete: the product leaves the catalog, but past sales stay intact. */
    async deleteProduct(id: number): Promise<void> {
      if (!(await productRepository.deactivate(id))) throw notFound();
    },
  };
}

export type ProductService = ReturnType<typeof createProductService>;
