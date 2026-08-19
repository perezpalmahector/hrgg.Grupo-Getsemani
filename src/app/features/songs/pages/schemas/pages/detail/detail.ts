import { Component, OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { SchemaPdfService } from '../../../../services/schema-pdf.service';
import { SchemaWordService } from '../../../../services/schema-word.service';

interface Author {
  name: string;
}

interface SchemaSong {
  id: number;
  slug: string;
  name: string;
  authors: Author[];
}

interface Schema {
  playId: number;
  slugPlayList: string;
  name: string;
  songs: SchemaSong[];
}

@Component({
  selector: 'app-schema-detail',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './detail.html',
  styleUrl: './detail.scss',
})
export class Detail implements OnInit {
  schema = signal<Schema | null>(null);

  loading = signal(true);

  error = signal(false);

  /**
   * ============================================================
   * ESTADOS DE GENERACIÓN
   * ============================================================
   */

  generatingPdf = signal(false);

  generatingWord = signal(false);

  constructor(
    private readonly http: HttpClient,
    private readonly route: ActivatedRoute,
    private readonly schemaPdfService: SchemaPdfService,
    private readonly schemaWordService: SchemaWordService,
  ) {}

  ngOnInit(): void {
    const slug = this.route.snapshot.paramMap.get('slug');

    if (!slug) {
      this.loading.set(false);
      this.error.set(true);

      return;
    }

    this.loadSchema(slug);
  }

  /**
   * ============================================================
   * CARGAR ESQUEMA
   * ============================================================
   */

  private loadSchema(slug: string): void {
    this.http.get<Schema[]>('/assets/data/list-schemas.json').subscribe({
      next: (schemas) => {
        const found = schemas.find((schema) => schema.slugPlayList === slug);

        if (found) {
          this.schema.set(found);
        } else {
          this.error.set(true);
        }

        this.loading.set(false);
      },

      error: (error) => {
        console.error('Error cargando el esquema:', error);

        this.error.set(true);

        this.loading.set(false);
      },
    });
  }

  /**
   * ============================================================
   * GENERAR PDF
   * ============================================================
   *
   * NO modifica el servicio.
   *
   * El servicio conserva:
   *
   * generateSchemaPdf(schema)
   */

  async generatePdf(): Promise<void> {
    const schema = this.schema();

    if (!schema) {
      return;
    }

    /**
     * Evitar doble clic.
     */
    if (this.generatingPdf() || this.generatingWord()) {
      return;
    }

    this.generatingPdf.set(true);

    try {
      await this.schemaPdfService.generateSchemaPdf(schema);
    } catch (error: unknown) {
      console.error('Error generando PDF:', error);
    } finally {
      this.generatingPdf.set(false);
    }
  }

  /**
   * ============================================================
   * GENERAR WORD
   * ============================================================
   *
   * IMPORTANTE:
   *
   * Se mantiene EXACTAMENTE:
   *
   * generateSchemaWord(schema)
   */

  async generateWord(): Promise<void> {
    const schema = this.schema();

    if (!schema) {
      return;
    }

    /**
     * Evitar doble clic.
     */
    if (this.generatingPdf() || this.generatingWord()) {
      return;
    }

    this.generatingWord.set(true);

    try {
      await this.schemaWordService.generateSchemaWord(schema);
    } catch (error: unknown) {
      console.error('Error generando Word:', error);
    } finally {
      this.generatingWord.set(false);
    }
  }

  /**
   * ============================================================
   * AUTORES
   * ============================================================
   */

  getAuthors(song: SchemaSong): string {
    return song.authors?.map((author) => author.name).join(', ') || '';
  }
}
