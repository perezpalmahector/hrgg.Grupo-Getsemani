import { Injectable } from '@angular/core';

export interface CustomSchemaSong {
  id: number;
  slug: string;
  name: string;
  order: number;
  authors?: {
    name: string;
  }[];
}

export interface CustomSchema {
  id: string;
  slugPlayList: string;
  name: string;
  type: string;
  songs: CustomSchemaSong[];
  isCustom: true;
}

@Injectable({
  providedIn: 'root',
})
export class CustomSchemaService {
  private readonly storageKey = 'getsemani-custom-schemas';

  getAll(): CustomSchema[] {
    try {
      const stored = localStorage.getItem(this.storageKey);

      if (!stored) {
        return [];
      }

      const parsed: unknown = JSON.parse(stored);

      if (!Array.isArray(parsed)) {
        return [];
      }

      return parsed.filter((schema): schema is CustomSchema => this.isValidSchema(schema));
    } catch (error: unknown) {
      console.error('Error leyendo los esquemas personalizados:', error);

      return [];
    }
  }

  add(schema: CustomSchema): void {
    const schemas = this.getAll();

    const updatedSchemas = [...schemas.filter((current) => current.id !== schema.id), schema];

    localStorage.setItem(this.storageKey, JSON.stringify(updatedSchemas));
  }

  update(schema: CustomSchema): void {
    this.add(schema);
  }

  remove(id: string): void {
    const schemas = this.getAll();

    const updatedSchemas = schemas.filter((schema) => schema.id !== id);

    localStorage.setItem(this.storageKey, JSON.stringify(updatedSchemas));
  }

  getById(id: string): CustomSchema | null {
    const schemas = this.getAll();

    return schemas.find((schema) => schema.id === id) ?? null;
  }

  getBySlug(slug: string): CustomSchema | null {
    const schemas = this.getAll();

    return schemas.find((schema) => schema.slugPlayList === slug) ?? null;
  }

  private isValidSchema(value: unknown): value is CustomSchema {
    if (typeof value !== 'object' || value === null) {
      return false;
    }

    const schema = value as Partial<CustomSchema>;

    return (
      typeof schema.id === 'string' &&
      typeof schema.slugPlayList === 'string' &&
      typeof schema.name === 'string' &&
      typeof schema.type === 'string' &&
      schema.isCustom === true &&
      Array.isArray(schema.songs)
    );
  }
}
