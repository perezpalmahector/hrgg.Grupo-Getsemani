import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { jsPDF } from 'jspdf';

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
export class SchemaPdfService {
  private readonly logoPath = '/assets/images/logo-getsemani.png';

  /*
   * ============================================================
   * MÉTODO PÚBLICO
   * ============================================================
   *
   * NO cambiar este nombre.
   *
   * list.ts llama:
   *
   * await this.schemaPdfService.generateSchemaPdf(schema);
   */
  async generateSchemaPdf(schema: Schema): Promise<void> {
    if (!schema?.songs?.length) {
      console.warn('El esquema no contiene cantos.');
      return;
    }

    try {
      /*
       * ========================================================
       * CARGAR DETALLE DE LOS CANTOS
       * ========================================================
       */

      const detailSongs = await firstValueFrom(
        this.http.get<DetailSong[]>('/assets/data/list-songs-detail.json'),
      );

      const songs: DetailSong[] = [];

      /*
       * IMPORTANTE:
       *
       * Conservamos exactamente el orden
       * definido por el esquema.
       */
      for (const schemaSong of schema.songs) {
        const detailSong = detailSongs.find((song) => song.slug === schemaSong.slug);

        if (detailSong) {
          songs.push(detailSong);
        } else {
          console.warn(`No se encontró el detalle del canto: ${schemaSong.slug}`);
        }
      }

      if (!songs.length) {
        console.error('No se encontraron los detalles de los cantos del esquema.');

        return;
      }

      await this.buildPdf(schema, songs);
    } catch (error: unknown) {
      console.error('Error generando PDF del esquema:', error);
    }
  }

  constructor(private readonly http: HttpClient) {}

  /*
   * ============================================================
   * CONSTRUIR PDF
   * ============================================================
   */
  private async buildPdf(schema: Schema, songs: DetailSong[]): Promise<void> {
    const pdf = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'letter',
      compress: true,
    });

    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();

    /*
     * ============================================================
     * DIMENSIONES
     * ============================================================
     */

    const marginLeft = 10;
    const marginRight = 10;
    const marginTop = 9;
    const marginBottom = 9;

    const headerHeight = 18;
    const footerHeight = 8;

    const contentTop = marginTop + headerHeight + 4;

    const contentBottom = pageHeight - marginBottom - footerHeight;

    /*
     * ============================================================
     * 3 COLUMNAS
     * ============================================================
     */

    const columnGap = 7;

    const availableWidth = pageWidth - marginLeft - marginRight - columnGap * 2;

    const columnWidth = availableWidth / 3;

    const columnX = [
      marginLeft,

      marginLeft + columnWidth + columnGap,

      marginLeft + (columnWidth + columnGap) * 2,
    ];

    /*
     * ============================================================
     * TIPOGRAFÍA
     * ============================================================
     */

    const lineHeight = 3.25;

    /*
     * ============================================================
     * LOGO
     * ============================================================
     */

    const logoData = await this.loadImageAsDataUrl(this.logoPath);

    /*
     * ============================================================
     * POSICIÓN ACTUAL
     * ============================================================
     */

    let currentColumn = 0;

    let currentY = contentTop;

    /*
     * Header inicial.
     */
    this.drawHeader(pdf, schema.name, logoData);

    /*
     * ============================================================
     * CANTOS
     * ============================================================
     */

    for (let songIndex = 0; songIndex < songs.length; songIndex++) {
      const song = songs[songIndex];

      const lines = this.getSongLines(song);

      /*
       * ==========================================================
       * NÚMERO CONSECUTIVO DEL CANTO
       * ==========================================================
       *
       * El número se genera según el orden real
       * en que los cantos serán escritos en el PDF.
       *
       * Ejemplo:
       *
       * 1. Canto
       * 2. Canto
       * 3. Canto
       */
      const songNumber = songIndex + 1;

      /*
       * ==========================================================
       * PREPARAR TÍTULO
       * ==========================================================
       *
       * Ahora el título incluye el número consecutivo.
       */
      pdf.setFont('times', 'bold');
      pdf.setFontSize(9.5);

      const numberedTitle = `${songNumber}. ${song.name}`;

      const titleLines = this.splitTextByWidth(pdf, numberedTitle, columnWidth);

      /*
       * ==========================================================
       * RESERVAR ESPACIO MÍNIMO PARA EL CANTO
       * ==========================================================
       *
       * Queremos evitar que un canto comience
       * al final de una columna sin suficiente
       * espacio para mostrar su inicio.
       *
       * Reservamos:
       *
       * título
       * +
       * separación
       * +
       * hasta 3 líneas del contenido.
       */

      const previewLines = Math.min(3, lines.length);

      const titleLineHeight = 3.5;

      const titleHeight = titleLines.length * titleLineHeight;

      const titleGap = 1;

      const previewHeight = previewLines * lineHeight;

      const songStartRequiredHeight = titleHeight + titleGap + previewHeight + 3;

      /*
       * ==========================================================
       * ¿CABE EL INICIO DEL CANTO?
       * ==========================================================
       *
       * Si no cabe:
       *
       * TODO el canto pasa a la siguiente columna.
       */
      if (currentY + songStartRequiredHeight > contentBottom) {
        const moved = this.moveToNextColumnOrPage(
          pdf,
          currentColumn,
          currentY,
          contentTop,
          contentBottom,
          columnX,
          schema.name,
          logoData,
        );

        currentColumn = moved.column;
        currentY = moved.y;
      }

      /*
       * ==========================================================
       * TÍTULO DEL CANTO
       * ==========================================================
       */

      pdf.setFont('times', 'bold');

      pdf.setFontSize(9.5);

      pdf.setTextColor(23, 38, 58);

      for (const titleLine of titleLines) {
        /*
         * Protección adicional.
         */
        if (currentY + titleLineHeight > contentBottom) {
          const moved = this.moveToNextColumnOrPage(
            pdf,
            currentColumn,
            currentY,
            contentTop,
            contentBottom,
            columnX,
            schema.name,
            logoData,
          );

          currentColumn = moved.column;
          currentY = moved.y;
        }

        pdf.text(titleLine, columnX[currentColumn], currentY);

        currentY += titleLineHeight;
      }

      /*
       * Separación entre título y contenido.
       */
      currentY += titleGap;

      /*
       * ==========================================================
       * TEXTO DEL CANTO
       * ==========================================================
       */

      for (const line of lines) {
        /*
         * ========================================================
         * CONFIGURAR FUENTE
         * ========================================================
         */

        this.configureLineStyle(pdf, line);

        /*
         * ========================================================
         * DIVIDIR RESPETANDO ESPACIOS
         * ========================================================
         */

        const chunks = this.splitPreservingSpaces(pdf, line.text ?? '', columnWidth);

        const requiredHeight = chunks.length * lineHeight;

        /*
         * ========================================================
         * COMPROBAR ESPACIO
         * ========================================================
         *
         * La línea completa se mantiene junta.
         */
        if (currentY + requiredHeight > contentBottom) {
          const moved = this.moveToNextColumnOrPage(
            pdf,
            currentColumn,
            currentY,
            contentTop,
            contentBottom,
            columnX,
            schema.name,
            logoData,
          );

          currentColumn = moved.column;
          currentY = moved.y;
        }

        /*
         * ========================================================
         * DIBUJAR
         * ========================================================
         */

        const usedLines = this.drawLine(pdf, line, columnX[currentColumn], currentY, columnWidth);

        /*
         * Avanzar exactamente el espacio
         * utilizado.
         */
        currentY += usedLines * lineHeight;
      }

      /*
       * ==========================================================
       * SEPARACIÓN ENTRE CANTOS
       * ==========================================================
       */

      currentY += 3;

      /*
       * Si estamos prácticamente al final,
       * el siguiente canto comenzará en la
       * siguiente columna.
       */
      if (currentY > contentBottom - 3) {
        const moved = this.moveToNextColumnOrPage(
          pdf,
          currentColumn,
          currentY,
          contentTop,
          contentBottom,
          columnX,
          schema.name,
          logoData,
        );

        currentColumn = moved.column;
        currentY = moved.y;
      }
    }

    /*
     * ============================================================
     * FOOTER
     * ============================================================
     */

    const totalPages = pdf.getNumberOfPages();

    for (let page = 1; page <= totalPages; page++) {
      pdf.setPage(page);

      this.drawFooter(pdf, page, pageWidth, pageHeight, marginRight, marginBottom);
    }

    /*
     * ============================================================
     * GUARDAR
     * ============================================================
     */

    const filename = `${this.sanitizeFilename(schema.name)}.pdf`;

    pdf.save(filename);
  }

  /*
   * ============================================================
   * CAMBIAR DE COLUMNA O DE PÁGINA
   * ============================================================
   */
  private moveToNextColumnOrPage(
    pdf: jsPDF,
    currentColumn: number,
    currentY: number,
    contentTop: number,
    contentBottom: number,
    columnX: number[],
    schemaName: string,
    logoData: string | null,
  ): {
    column: number;
    y: number;
  } {
    /*
     * Siguiente columna.
     */
    if (currentColumn < 2) {
      return {
        column: currentColumn + 1,
        y: contentTop,
      };
    }

    /*
     * Nueva página.
     */
    pdf.addPage();

    this.drawHeader(pdf, schemaName, logoData);

    return {
      column: 0,
      y: contentTop,
    };
  }

  /*
   * ============================================================
   * HEADER
   * ============================================================
   */
  private drawHeader(pdf: jsPDF, schemaName: string, logoData: string | null): void {
    const pageWidth = pdf.internal.pageSize.getWidth();

    const marginLeft = 10;
    const marginRight = 10;

    /*
     * Logo.
     */
    if (logoData) {
      pdf.addImage(logoData, 'PNG', marginLeft, 5, 30, 12, undefined, 'FAST');
    }

    /*
     * Nombre del esquema.
     */
    pdf.setFont('times', 'normal');

    pdf.setFontSize(16);

    pdf.setTextColor(23, 38, 58);

    pdf.text(schemaName, pageWidth / 2, 13, {
      align: 'center',
    });

    /*
     * Línea dorada.
     */
    pdf.setDrawColor(184, 137, 46);

    pdf.setLineWidth(0.35);

    pdf.line(marginLeft, 20, pageWidth - marginRight, 20);
  }

  /*
   * ============================================================
   * FOOTER
   * ============================================================
   */
  private drawFooter(
    pdf: jsPDF,
    page: number,
    pageWidth: number,
    pageHeight: number,
    marginRight: number,
    marginBottom: number,
  ): void {
    /*
     * Línea superior.
     */
    pdf.setDrawColor(230, 225, 213);

    pdf.setLineWidth(0.25);

    pdf.line(
      10,
      pageHeight - marginBottom - 4,
      pageWidth - marginRight,
      pageHeight - marginBottom - 4,
    );

    /*
     * SOLO número de página.
     *
     * Alineado a la derecha.
     */
    pdf.setFont('helvetica', 'normal');

    pdf.setFontSize(7);

    pdf.setTextColor(128, 96, 32);

    pdf.text(String(page), pageWidth - marginRight, pageHeight - marginBottom, {
      align: 'right',
    });
  }

  /*
   * ============================================================
   * CONFIGURAR ESTILO DE LÍNEA
   * ============================================================
   */
  private configureLineStyle(pdf: jsPDF, line: Line): void {
    switch (line.type) {
      /*
       * H = armonía / acordes
       */
      case 'H':
        pdf.setTextColor(184, 137, 46);

        pdf.setFont('courier', 'bold');

        break;

      /*
       * M = melodía
       */
      case 'M':
        pdf.setTextColor(136, 136, 136);

        pdf.setFont('courier', 'normal');

        break;

      /*
       * L = letra
       */
      case 'L':
      default:
        pdf.setTextColor(34, 34, 34);

        pdf.setFont('courier', 'normal');

        break;
    }

    pdf.setFontSize(7.3);
  }

  /*
   * ============================================================
   * DIBUJAR LÍNEA
   * ============================================================
   */
  private drawLine(pdf: jsPDF, line: Line, x: number, y: number, columnWidth: number): number {
    /*
     * Configurar color y fuente.
     */
    this.configureLineStyle(pdf, line);

    /*
     * Dividir respetando espacios.
     */
    const chunks = this.splitPreservingSpaces(pdf, line.text ?? '', columnWidth);

    const lineHeight = 3.25;

    /*
     * Dibujar cada fragmento.
     */
    for (let i = 0; i < chunks.length; i++) {
      pdf.text(chunks[i], x, y + i * lineHeight);
    }

    /*
     * Devolver exactamente cuántos
     * renglones físicos utilizamos.
     */
    return chunks.length;
  }

  /*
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

  /*
   * ============================================================
   * DIVISIÓN RESPETANDO ESPACIOS
   * ============================================================
   */
  private splitPreservingSpaces(pdf: jsPDF, text: string, maxWidth: number): string[] {
    if (!text) {
      return [''];
    }

    const result: string[] = [];

    let current = '';

    for (const char of text) {
      const candidate = current + char;

      if (current.length > 0 && this.getTextWidth(pdf, candidate) > maxWidth) {
        result.push(current);

        current = char;
      } else {
        current = candidate;
      }
    }

    if (current.length > 0) {
      result.push(current);
    }

    return result.length ? result : [''];
  }

  /*
   * ============================================================
   * DIVIDIR TÍTULO
   * ============================================================
   */
  private splitTextByWidth(pdf: jsPDF, text: string, maxWidth: number): string[] {
    if (!text) {
      return [''];
    }

    const words = text.split(' ');

    const lines: string[] = [];

    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;

      if (this.getTextWidth(pdf, candidate) <= maxWidth) {
        current = candidate;

        continue;
      }

      if (current) {
        lines.push(current);
      }

      /*
       * Si una palabra sola es demasiado larga,
       * también la dividimos.
       */
      if (this.getTextWidth(pdf, word) > maxWidth) {
        const pieces = this.splitPreservingSpaces(pdf, word, maxWidth);

        for (let i = 0; i < pieces.length - 1; i++) {
          lines.push(pieces[i]);
        }

        current = pieces[pieces.length - 1];
      } else {
        current = word;
      }
    }

    if (current) {
      lines.push(current);
    }

    return lines.length ? lines : [''];
  }

  /*
   * ============================================================
   * MEDIR TEXTO
   * ============================================================
   */
  private getTextWidth(pdf: jsPDF, text: string): number {
    return pdf.getTextWidth(text);
  }

  /*
   * ============================================================
   * CARGAR LOGO
   * ============================================================
   */
  private async loadImageAsDataUrl(src: string): Promise<string | null> {
    try {
      const response = await fetch(src);

      if (!response.ok) {
        console.warn(`No se pudo cargar el logo: ${src}`);

        return null;
      }

      const blob = await response.blob();

      return await new Promise<string | null>((resolve) => {
        const reader = new FileReader();

        reader.onload = () => {
          resolve(typeof reader.result === 'string' ? reader.result : null);
        };

        reader.onerror = () => {
          resolve(null);
        };

        reader.readAsDataURL(blob);
      });
    } catch (error: unknown) {
      console.warn('No se pudo cargar el logo para el PDF:', error);

      return null;
    }
  }

  /*
   * ============================================================
   * NOMBRE DE ARCHIVO
   * ============================================================
   */
  private sanitizeFilename(filename: string): string {
    return filename
      .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .substring(0, 150);
  }
}
