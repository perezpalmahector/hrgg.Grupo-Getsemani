import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  ImageRun,
  Packer,
  PageNumber,
  Paragraph,
  SectionType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';

interface Line {
  id: number;
  type: 'H' | 'M' | 'L';
  order: number;
  text: string;
}

interface Section {
  id: number;
  type: string;
  order: number;
  number?: number;
  lines: Line[];
}

interface DetailSong {
  id: number;
  name: string;
  slug: string;
  sections: Section[];
}

interface SchemaSong {
  id: number;
  slug: string;
  name: string;
  authors?: {
    name: string;
  }[];
}

interface Schema {
  playId: number;
  slugPlayList: string;
  name: string;
  songs: SchemaSong[];
}

@Injectable({
  providedIn: 'root',
})
export class SchemaWordService {
  private readonly logoPath = '/assets/images/logo-getsemani.png';

  constructor(private readonly http: HttpClient) {}

  /**
   * ============================================================
   * MÉTODO PÚBLICO
   * ============================================================
   *
   * NO CAMBIAR ESTE NOMBRE.
   *
   * list.ts llama:
   *
   * this.schemaWordService.generateSchemaWord(schema)
   */
  async generateSchemaWord(schema: Schema): Promise<void> {
    if (!schema?.songs?.length) {
      console.warn('El esquema no contiene cantos.');

      return;
    }

    try {
      /**
       * ========================================================
       * CARGAR DETALLE DE LOS CANTOS
       * ========================================================
       */

      const detailSongs = await firstValueFrom(
        this.http.get<DetailSong[]>('/assets/data/list-songs-detail.json'),
      );

      /**
       * Mantener exactamente el orden
       * del esquema.
       */
      const songs: DetailSong[] = [];

      for (const schemaSong of schema.songs) {
        const detailSong = detailSongs.find((song) => song.slug === schemaSong.slug);

        if (detailSong) {
          songs.push(detailSong);
        } else {
          console.warn(`No se encontró el detalle del canto: ${schemaSong.slug}`);
        }
      }

      if (!songs.length) {
        console.error('No se encontraron los detalles de los cantos.');

        return;
      }

      /**
       * ========================================================
       * LOGO
       * ========================================================
       */

      const logoBuffer = await this.loadImageAsArrayBuffer(this.logoPath);

      /**
       * ========================================================
       * CREAR DOCUMENTO
       * ========================================================
       */

      const document = this.createDocument(schema, songs, logoBuffer);

      /**
       * ========================================================
       * GENERAR DOCX
       * ========================================================
       */

      const blob = await Packer.toBlob(document);

      /**
       * ========================================================
       * DESCARGAR
       * ========================================================
       */

      const filename = `${this.sanitizeFilename(schema.name)}.docx`;

      this.downloadBlob(blob, filename);
    } catch (error: unknown) {
      console.error('Error generando Word del esquema:', error);
    }
  }

  /**
   * ============================================================
   * CREAR DOCUMENTO
   * ============================================================
   */
  private createDocument(
    schema: Schema,
    songs: DetailSong[],
    logoBuffer: ArrayBuffer | null,
  ): Document {
    const children: Paragraph[] = [];

    /**
     * ========================================================
     * CANTOS
     * ========================================================
     *
     * NO dividimos un canto manualmente en 3.
     *
     * Word recibe todo el contenido en orden.
     *
     * Las tres columnas hacen automáticamente:
     *
     * columna 1
     * ↓
     * columna 2
     * ↓
     * columna 3
     * ↓
     * página siguiente
     */
    for (let songIndex = 0; songIndex < songs.length; songIndex++) {
      const song = songs[songIndex];

      /**
       * Número consecutivo del canto.
       *
       * songIndex empieza en 0,
       * por eso sumamos 1.
       */
      const songNumber = songIndex + 1;

      /**
       * ======================================================
       * TÍTULO DEL CANTO
       * ======================================================
       *
       * Ahora aparece:
       *
       * 1. Nombre del canto
       * 2. Nombre del siguiente canto
       * 3. ...
       */
      children.push(this.createSongTitle(songNumber, song.name));

      /**
       * ======================================================
       * LÍNEAS DEL CANTO
       * ======================================================
       */

      const lines = this.getSongLines(song);

      for (const line of lines) {
        children.push(this.createLineParagraph(line));
      }

      /**
       * ======================================================
       * SEPARACIÓN ENTRE CANTOS
       * ======================================================
       */

      children.push(
        new Paragraph({
          spacing: {
            before: 0,
            after: 90,
          },

          children: [],
        }),
      );
    }

    /**
     * ========================================================
     * HEADER
     * ========================================================
     */

    const header = this.createHeader(schema.name, logoBuffer);

    /**
     * ========================================================
     * FOOTER
     * ========================================================
     */

    const footer = this.createFooter();

    /**
     * ========================================================
     * DOCUMENTO
     * ========================================================
     */

    return new Document({
      sections: [
        {
          properties: {
            type: SectionType.CONTINUOUS,

            /**
             * ==================================================
             * CARTA HORIZONTAL
             * ==================================================
             */
            page: {
              size: {
                width: 15840,
                height: 12240,
              },

              margin: {
                top: 620,
                bottom: 650,
                left: 720,
                right: 720,
                header: 260,
                footer: 300,
              },
            },

            /**
             * ==================================================
             * 3 COLUMNAS
             * ==================================================
             */
            column: {
              count: 3,
              space: 360,
            },
          },

          headers: {
            default: header,
          },

          footers: {
            default: footer,
          },

          children,
        },
      ],
    });
  }

  /**
   * ============================================================
   * HEADER
   * ============================================================
   *
   * Logo a la izquierda.
   *
   * Nombre centrado.
   *
   * Línea dorada debajo.
   */
  private createHeader(schemaName: string, logoBuffer: ArrayBuffer | null): Header {
    /**
     * ========================================================
     * LOGO
     * ========================================================
     */

    const logoCell = new TableCell({
      width: {
        size: 1800,
        type: WidthType.DXA,
      },

      margins: {
        top: 0,
        bottom: 0,
        left: 0,
        right: 0,
      },

      borders: {
        top: {
          style: BorderStyle.NONE,
          size: 0,
          color: 'FFFFFF',
        },

        bottom: {
          style: BorderStyle.NONE,
          size: 0,
          color: 'FFFFFF',
        },

        left: {
          style: BorderStyle.NONE,
          size: 0,
          color: 'FFFFFF',
        },

        right: {
          style: BorderStyle.NONE,
          size: 0,
          color: 'FFFFFF',
        },
      },

      children: [
        new Paragraph({
          alignment: AlignmentType.LEFT,

          spacing: {
            before: 0,
            after: 0,
            line: 200,
          },

          children: logoBuffer
            ? [
                new ImageRun({
                  type: 'png',

                  data: logoBuffer,

                  transformation: {
                    width: 72,
                    height: 29,
                  },
                }),
              ]
            : [],
        }),
      ],
    });

    /**
     * ========================================================
     * TÍTULO
     * ========================================================
     */

    const titleCell = new TableCell({
      width: {
        size: 10800,
        type: WidthType.DXA,
      },

      margins: {
        top: 0,
        bottom: 0,
        left: 0,
        right: 0,
      },

      borders: {
        top: {
          style: BorderStyle.NONE,
          size: 0,
          color: 'FFFFFF',
        },

        bottom: {
          style: BorderStyle.NONE,
          size: 0,
          color: 'FFFFFF',
        },

        left: {
          style: BorderStyle.NONE,
          size: 0,
          color: 'FFFFFF',
        },

        right: {
          style: BorderStyle.NONE,
          size: 0,
          color: 'FFFFFF',
        },
      },

      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,

          spacing: {
            before: 0,
            after: 0,
            line: 220,
          },

          children: [
            new TextRun({
              text: schemaName || '',

              font: {
                name: 'Times New Roman',
              },

              size: 25,

              color: '17263A',

              bold: false,
            }),
          ],
        }),
      ],
    });

    /**
     * ========================================================
     * CELDA DERECHA VACÍA
     * ========================================================
     */

    const emptyCell = new TableCell({
      width: {
        size: 1800,
        type: WidthType.DXA,
      },

      margins: {
        top: 0,
        bottom: 0,
        left: 0,
        right: 0,
      },

      borders: {
        top: {
          style: BorderStyle.NONE,
          size: 0,
          color: 'FFFFFF',
        },

        bottom: {
          style: BorderStyle.NONE,
          size: 0,
          color: 'FFFFFF',
        },

        left: {
          style: BorderStyle.NONE,
          size: 0,
          color: 'FFFFFF',
        },

        right: {
          style: BorderStyle.NONE,
          size: 0,
          color: 'FFFFFF',
        },
      },

      children: [
        new Paragraph({
          spacing: {
            before: 0,
            after: 0,
          },

          children: [],
        }),
      ],
    });

    /**
     * ========================================================
     * TABLA DEL HEADER
     * ========================================================
     */

    const headerTable = new Table({
      width: {
        size: 14400,
        type: WidthType.DXA,
      },

      columnWidths: [1800, 10800, 1800],

      borders: {
        top: {
          style: BorderStyle.NONE,
          size: 0,
          color: 'FFFFFF',
        },

        bottom: {
          style: BorderStyle.NONE,
          size: 0,
          color: 'FFFFFF',
        },

        left: {
          style: BorderStyle.NONE,
          size: 0,
          color: 'FFFFFF',
        },

        right: {
          style: BorderStyle.NONE,
          size: 0,
          color: 'FFFFFF',
        },

        insideHorizontal: {
          style: BorderStyle.NONE,
          size: 0,
          color: 'FFFFFF',
        },

        insideVertical: {
          style: BorderStyle.NONE,
          size: 0,
          color: 'FFFFFF',
        },
      },

      rows: [
        new TableRow({
          children: [logoCell, titleCell, emptyCell],
        }),
      ],
    });

    /**
     * ========================================================
     * LÍNEA DIVISORIA DORADA
     * ========================================================
     */

    const divider = new Paragraph({
      spacing: {
        before: 35,
        after: 0,
        line: 1,
      },

      border: {
        bottom: {
          color: 'B8892E',
          size: 8,
          style: BorderStyle.SINGLE,
          space: 1,
        },
      },

      children: [
        new TextRun({
          text: ' ',
          size: 1,
          color: 'FFFFFF',
        }),
      ],
    });

    /**
     * ========================================================
     * HEADER FINAL
     * ========================================================
     */

    return new Header({
      children: [
        headerTable,

        divider,

        new Paragraph({
          spacing: {
            before: 0,
            after: 0,
            line: 1,
          },

          children: [],
        }),
      ],
    });
  }

  /**
   * ============================================================
   * FOOTER
   * ============================================================
   *
   * SOLO número de página.
   *
   * No aparece "PAGE".
   */
  private createFooter(): Footer {
    return new Footer({
      children: [
        new Paragraph({
          alignment: AlignmentType.RIGHT,

          spacing: {
            before: 0,
            after: 0,
          },

          children: [
            new TextRun({
              children: [PageNumber.CURRENT],

              font: {
                name: 'Arial',
              },

              size: 14,

              color: '806020',
            }),
          ],
        }),
      ],
    });
  }

  /**
   * ============================================================
   * TÍTULO DEL CANTO
   * ============================================================
   *
   * Ahora recibe:
   *
   * número + nombre
   *
   * Ejemplo:
   *
   * 1. Reina de los Cielos
   */
  private createSongTitle(number: number, name: string): Paragraph {
    return new Paragraph({
      /**
       * Mantener título junto con
       * la primera línea siempre que sea posible.
       */
      keepNext: true,

      spacing: {
        before: 100,
        after: 55,
        line: 250,
      },

      children: [
        new TextRun({
          text: `${number}. ${name || ''}`,

          font: {
            name: 'Courier New',
          },

          size: 17,

          bold: true,

          color: '17263A',
        }),
      ],
    });
  }

  /**
   * ============================================================
   * LÍNEA DEL CANTO
   * ============================================================
   */
  private createLineParagraph(line: Line): Paragraph {
    let color = '222222';

    let bold = false;

    switch (line.type) {
      /**
       * Armonía / acordes.
       */
      case 'H':
        color = 'B8892E';
        bold = true;
        break;

      /**
       * Melodía.
       */
      case 'M':
        color = '888888';
        bold = false;
        break;

      /**
       * Letra.
       */
      case 'L':
        color = '222222';
        bold = false;
        break;

      default:
        color = '222222';
        bold = false;
        break;
    }

    return new Paragraph({
      /**
       * No dividir físicamente una línea.
       */
      keepLines: true,

      spacing: {
        before: 0,

        /**
         * Más espacio entre renglones
         * para evitar que se encimen.
         */
        after: 75,

        line: 270,
      },

      children: [
        new TextRun({
          text: line.text ?? '',

          /**
           * Fuente monoespaciada.
           *
           * Mantiene espacios y posiciones
           * de acordes.
           */
          font: {
            name: 'Courier New',
          },

          size: 14,

          bold,

          color,
        }),
      ],
    });
  }

  /**
   * ============================================================
   * OBTENER LÍNEAS DEL CANTO
   * ============================================================
   */
  private getSongLines(song: DetailSong): Line[] {
    if (!song.sections?.length) {
      return [];
    }

    return song.sections
      .slice()
      .sort((a, b) => a.order - b.order)
      .flatMap((section) => (section.lines ?? []).slice().sort((a, b) => a.order - b.order));
  }

  /**
   * ============================================================
   * CARGAR LOGO
   * ============================================================
   */
  private async loadImageAsArrayBuffer(src: string): Promise<ArrayBuffer | null> {
    try {
      const response = await fetch(src);

      if (!response.ok) {
        console.warn(`No se pudo cargar el logo: ${src}`);

        return null;
      }

      return await response.arrayBuffer();
    } catch (error: unknown) {
      console.warn('No se pudo cargar el logo para Word:', error);

      return null;
    }
  }

  /**
   * ============================================================
   * DESCARGAR ARCHIVO
   * ============================================================
   */
  private downloadBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');

    link.href = url;

    link.download = filename;

    link.style.display = 'none';

    document.body.appendChild(link);

    link.click();

    document.body.removeChild(link);

    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  /**
   * ============================================================
   * SANITIZAR NOMBRE
   * ============================================================
   */
  private sanitizeFilename(filename: string): string {
    const clean = filename
      .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .substring(0, 150);

    return clean || 'esquema';
  }
}
