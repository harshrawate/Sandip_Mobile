export interface Category {
  id: number;
  name: string;
  slug: string;
  sort_order: number;
}

export interface ProductImage {
  id: number;
  url: string;
  sort_order: number;
}

export interface Product {
  id: number;
  category_id: number;
  name: string;
  slug: string;
  brand: string;
  price: string;
  mrp: string | null;
  description: string;
  specs: Record<string, unknown>;
  is_available: boolean;
  is_featured: boolean;
  created_at: string;
  images: ProductImage[];
}
