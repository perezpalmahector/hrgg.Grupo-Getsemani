import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

import {
  AlignmentType,
  BorderStyle,
  ColumnBreak,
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
       * Mantener exactamente el orden del esquema.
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
   *
   * CARTA HORIZONTAL:
   *
   * 11" x 8.5"
   *
   * MÁRGENES:
   *
   * Arriba:     1"
   * Abajo:      1"
   * Izquierda:  1.25"
   * Derecha:    1.25"
   *
   * ============================================================
   *
   * DISTRIBUCIÓN
   * ============================================================
   *
   * 1 CANTO:
   *
   *   Canto 1 → columna 1
   *
   * 2 CANTOS:
   *
   *   Canto 1 → columna 1
   *   Canto 2 → columna 2
   *
   *   Si el canto 2 necesita más espacio:
   *
   *   Canto 2 → columna 2 → columna 3
   *
   * 3 CANTOS:
   *
   *   Canto 1 → columna 1
   *   Canto 2 → columna 2
   *   Canto 2 puede continuar → columna 3
   *   Canto 3 continúa después del canto 2.
   *
   * IMPORTANTE:
   *
   * NO se coloca ColumnBreak antes del canto 3.
   *
   * Esto permite que el canto 2 utilice
   * el espacio restante de la tercera columna.
   *
   * ============================================================
   *
   * MÁS DE 3 CANTOS:
   *
   * Flujo normal:
   *
   * columna 1 → columna 2 → columna 3 → página siguiente.
   */
  private createDocument(
    schema: Schema,
    songs: DetailSong[],
    logoBuffer: ArrayBuffer | null,
  ): Document {
    const header = this.createHeader(schema.name, logoBuffer);

    const footer = this.createFooter();

    /**
     * ========================================================
     * CREAR CONTENIDO
     * ========================================================
     */

    const children: Paragraph[] = [];

    /**
     * ========================================================
     * CASO 1-3 CANTOS
     * ========================================================
     *
     * Usamos tres columnas reales de Word.
     *
     * Solo hacemos salto de columna después
     * del primer canto.
     *
     * NO hacemos salto antes del tercero.
     */
    if (songs.length <= 3) {
      for (let songIndex = 0; songIndex < songs.length; songIndex++) {
        const song = songs[songIndex];

        const songNumber = songIndex + 1;

        /**
         * ======================================================
         * CANTO 1
         * ======================================================
         *
         * Termina donde corresponda.
         *
         * Después pasamos a columna 2.
         */
        if (songIndex === 1) {
          children.push(this.createColumnBreak());
        }

        /**
         * ======================================================
         * TÍTULO
         * ======================================================
         */

        children.push(this.createSongTitle(songNumber, song.name));

        /**
         * ======================================================
         * LÍNEAS
         * ======================================================
         */

        const lines = this.getSongLines(song);

        for (const line of lines) {
          children.push(this.createLineParagraph(line));
        }
      }
    } else {
      /**
       * ========================================================
       * MÁS DE 3 CANTOS
       * ========================================================
       *
       * SIN ColumnBreak.
       *
       * Todo fluye naturalmente.
       */

      for (let songIndex = 0; songIndex < songs.length; songIndex++) {
        const song = songs[songIndex];

        const songNumber = songIndex + 1;

        /**
         * Título.
         */
        children.push(this.createSongTitle(songNumber, song.name));

        /**
         * Líneas.
         */
        const lines = this.getSongLines(song);

        for (const line of lines) {
          children.push(this.createLineParagraph(line));
        }
      }
    }

    /**
     * ========================================================
     * DOCUMENTO
     * ========================================================
     *
     * El ancho y alto están definidos directamente
     * para carta horizontal.
     *
     * NO se utiliza una propiedad orientation.
     *
     * Esto evita el error que apareció anteriormente
     * con Orientation.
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
             *
             * 11" x 8.5"
             *
             * Word usa twips:
             *
             * 1440 = 1"
             *
             * 15840 = 11"
             * 12240 = 8.5"
             */
            page: {
              size: {
                width: 15840,
                height: 12240,
              },

              /**
               * =================================================
               * MÁRGENES
               * =================================================
               *
               * 1" arriba.
               * 1" abajo.
               * 1.25" izquierda.
               * 1.25" derecha.
               */
              margin: {
                top: 1440,
                bottom: 1440,
                left: 1800,
                right: 1800,

                /**
                 * Distancia del encabezado
                 * al borde superior.
                 *
                 * Esto NO aumenta el espacio
                 * entre el header y el texto.
                 */
                header: 360,

                /**
                 * Distancia del pie.
                 */
                footer: 360,
              },
            },

            /**
             * ==================================================
             * TRES COLUMNAS REALES
             * ==================================================
             *
             * Separación mínima.
             *
             * 120 twips ≈ 0.083".
             */
            column: {
              count: 3,
              space: 120,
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
   * SALTO DE COLUMNA
   * ============================================================
   *
   * Se utiliza únicamente para colocar
   * el segundo canto en la segunda columna.
   *
   * NO se utiliza antes del tercer canto.
   */
  private createColumnBreak(): Paragraph {
    return new Paragraph({
      spacing: {
        before: 0,
        after: 0,
        line: 240,
        lineRule: 'auto',
      },

      children: [new ColumnBreak()],
    });
  }

  /**
   * ============================================================
   * HEADER
   * ============================================================
   *
   * IMPORTANTE:
   *
   * El header termina directamente en la línea dorada.
   *
   * NO existe:
   *
   * Paragraph vacío
   *
   * después de la línea.
   *
   * Así evitamos el espacio artificial
   * que estaba apareciendo entre:
   *
   * línea dorada
   * ↓
   * primer canto
   */
  private createHeader(schemaName: string, logoBuffer: ArrayBuffer | null): Header {
    /**
     * ========================================================
     * ANCHO
     * ========================================================
     *
     * Área útil:
     *
     * 11"
     * - 1.25"
     * - 1.25"
     * = 8.5"
     *
     * 8.5" = 12240 twips.
     */
    const headerWidth = 12240;

    /**
     * Distribución del header.
     */
    const logoWidth = 1500;
    const titleWidth = 9240;
    const rightWidth = 1500;

    const noBorders = this.getNoBorders();

    /**
     * ========================================================
     * LOGO
     * ========================================================
     */

    const logoCell = new TableCell({
      width: {
        size: logoWidth,
        type: WidthType.DXA,
      },

      margins: {
        top: 0,
        bottom: 0,
        left: 0,
        right: 0,
      },

      borders: noBorders,

      children: [
        new Paragraph({
          alignment: AlignmentType.LEFT,

          spacing: {
            before: 0,
            after: 0,

            /**
             * Interlineado sencillo.
             */
            line: 200,
            lineRule: 'auto',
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
     * TÍTULO HEADER
     * ========================================================
     */

    const titleCell = new TableCell({
      width: {
        size: titleWidth,
        type: WidthType.DXA,
      },

      margins: {
        top: 0,
        bottom: 0,
        left: 0,
        right: 0,
      },

      borders: noBorders,

      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,

          spacing: {
            before: 0,
            after: 0,
            line: 200,
            lineRule: 'auto',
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
     * CELDA DERECHA
     * ========================================================
     */

    const emptyCell = new TableCell({
      width: {
        size: rightWidth,
        type: WidthType.DXA,
      },

      margins: {
        top: 0,
        bottom: 0,
        left: 0,
        right: 0,
      },

      borders: noBorders,

      children: [
        new Paragraph({
          spacing: {
            before: 0,
            after: 0,
            line: 200,
            lineRule: 'auto',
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
        size: headerWidth,
        type: WidthType.DXA,
      },

      columnWidths: [logoWidth, titleWidth, rightWidth],

      borders: {
        ...noBorders,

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
     * LÍNEA DORADA
     * ========================================================
     *
     * IMPORTANTE:
     *
     * No agregamos ningún Paragraph después.
     *
     * Esta línea es el último elemento del header.
     */
    const divider = new Paragraph({
      spacing: {
        before: 0,
        after: 0,
        line: 1,
        lineRule: 'auto',
      },

      border: {
        bottom: {
          color: 'B8892E',
          size: 8,
          style: BorderStyle.SINGLE,
          space: 0,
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
     *
     * Solo existen dos elementos:
     *
     * 1. Tabla.
     * 2. Línea dorada.
     *
     * NO existe párrafo vacío.
     */
    return new Header({
      children: [headerTable, divider],
    });
  }

  /**
   * ============================================================
   * FOOTER
   * ============================================================
   */
  private createFooter(): Footer {
    return new Footer({
      children: [
        new Paragraph({
          alignment: AlignmentType.RIGHT,

          spacing: {
            before: 0,
            after: 0,
            line: 240,
            lineRule: 'auto',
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
   * Cascadia Mono.
   *
   * 8 pt.
   *
   * Interlineado sencillo.
   *
   * Sin espacio antes.
   *
   * Sin espacio después.
   *
   * NO keepNext.
   *
   * NO keepLines.
   */
  private createSongTitle(number: number, name: string): Paragraph {
    return new Paragraph({
      spacing: {
        before: 0,
        after: 0,
        line: 240,
        lineRule: 'auto',
      },

      children: [
        new TextRun({
          text: `${number}. ${name || ''}`,

          font: {
            name: 'Cascadia Mono',
          },

          /**
           * 16 half-points = 8 pt.
           */
          size: 16,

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
   *
   * Cascadia Mono.
   *
   * 8 pt.
   *
   * Interlineado sencillo.
   *
   * Sin espacio antes/después.
   *
   * No keepNext.
   *
   * No keepLines.
   */
  private createLineParagraph(line: Line): Paragraph {
    let color = '222222';
    let bold = false;

    switch (line.type) {
      /**
       * H = armonía / acordes.
       */
      case 'H':
        color = 'B8892E';
        bold = true;
        break;

      /**
       * M = melodía.
       */
      case 'M':
        color = '888888';
        bold = false;
        break;

      /**
       * L = letra.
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
      spacing: {
        before: 0,
        after: 0,

        /**
         * 240 twips = interlineado sencillo.
         */
        line: 240,

        lineRule: 'auto',
      },

      children: [
        new TextRun({
          text: line.text ?? '',

          font: {
            name: 'Cascadia Mono',
          },

          /**
           * 8 pt.
           */
          size: 16,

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
   * BORDES INVISIBLES
   * ============================================================
   */
  private getNoBorders() {
    return {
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
    };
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
