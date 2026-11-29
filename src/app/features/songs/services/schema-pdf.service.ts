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

  constructor(private readonly http: HttpClient) {}

  /*
   * ============================================================
   * MÉTODO PÚBLICO GENERAR
   * ============================================================
   */
  async generateSchemaPdf(schema: Schema): Promise<void> {
    if (!schema?.songs?.length) {
      console.warn('El esquema no contiene cantos.');
      return;
    }

    try {
      const detailSongs = await firstValueFrom(
        this.http.get<DetailSong[]>('/assets/data/list-songs-detail.json'),
      );

      const songs: DetailSong[] = [];

      /*
       * Mantener exactamente el orden del esquema.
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
     * MÁRGENES
     * ============================================================
     */

    const marginLeft = 9;
    const marginRight = 9;

    const marginTop = 8;
    const marginBottom = 7;

    const headerHeight = 14;
    const footerHeight = 5;

    const contentTop = marginTop + headerHeight + 2;

    const contentBottom = pageHeight - marginBottom - footerHeight;

    /*
     * ============================================================
     * COLUMNAS
     * ============================================================
     *
     * Separación muy pequeña entre columnas.
     */
    const columnGap = 3;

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

    const lineHeight = 3.05;

    const titleFontSize = 8.8;
    const titleLineHeight = 3.3;

    /*
     * ============================================================
     * LOGO
     * ============================================================
     */

    const logoData = await this.loadImageAsDataUrl(this.logoPath);

    /*
     * ============================================================
     * POSICIÓN
     * ============================================================
     */

    let currentColumn = 0;
    let currentY = contentTop;

    /*
     * Header.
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

      const songNumber = songIndex + 1;

      /*
       * ----------------------------------------------------------
       * PREPARAR TÍTULO
       * ----------------------------------------------------------
       */

      pdf.setFont('times', 'bold');
      pdf.setFontSize(titleFontSize);

      const numberedTitle = `${songNumber}. ${song.name}`;

      const titleLines = this.splitTextByWidth(pdf, numberedTitle, columnWidth);

      /*
       * ----------------------------------------------------------
       * CALCULAR ALTURA REAL DEL CANTO
       * ----------------------------------------------------------
       *
       * Primero calculamos cuánto ocupa realmente el canto.
       *
       * Esto permite decidir si cabe completo en la columna.
       */
      const songHeight = this.calculateSongHeight(
        pdf,
        titleLines,
        lines,
        columnWidth,
        titleLineHeight,
        lineHeight,
      );

      /*
       * ----------------------------------------------------------
       * SI NO CABE COMPLETO, CAMBIAR DE COLUMNA
       * ----------------------------------------------------------
       *
       * Esto evita dejar un canto partido innecesariamente.
       */
      if (currentY !== contentTop && currentY + songHeight > contentBottom) {
        const moved = this.moveToNextColumnOrPage(
          pdf,
          currentColumn,
          contentTop,
          columnX,
          schema.name,
          logoData,
        );

        currentColumn = moved.column;
        currentY = moved.y;
      }

      /*
       * ----------------------------------------------------------
       * SI EL CANTO ES MÁS ALTO QUE UNA COLUMNA
       * ----------------------------------------------------------
       *
       * En ese caso no tiene sentido moverlo continuamente.
       * Se permite que continúe normalmente.
       */
      const songX = columnX[currentColumn];

      /*
       * ----------------------------------------------------------
       * TÍTULO
       * ----------------------------------------------------------
       */

      pdf.setFont('times', 'bold');
      pdf.setFontSize(titleFontSize);
      pdf.setTextColor(23, 38, 58);

      for (const titleLine of titleLines) {
        if (currentY + titleLineHeight > contentBottom) {
          const moved = this.moveToNextColumnOrPage(
            pdf,
            currentColumn,
            contentTop,
            columnX,
            schema.name,
            logoData,
          );

          currentColumn = moved.column;
          currentY = moved.y;
        }

        /*
         * Protección contra valores inválidos.
         */
        if (typeof titleLine === 'string' && titleLine.length > 0) {
          pdf.text(titleLine, columnX[currentColumn], currentY);
        }

        currentY += titleLineHeight;
      }

      /*
       * Una separación mínima entre título y primera línea.
       */
      currentY += 0.5;

      /*
       * ----------------------------------------------------------
       * CONTENIDO
       * ----------------------------------------------------------
       */

      for (const line of lines) {
        this.configureLineStyle(pdf, line);

        const chunks = this.splitPreservingSpaces(pdf, line.text ?? '', columnWidth);

        const requiredHeight = chunks.length * lineHeight;

        /*
         * Si la línea completa no cabe,
         * pasar a la siguiente columna.
         */
        if (currentY + requiredHeight > contentBottom && currentY > contentTop) {
          const moved = this.moveToNextColumnOrPage(
            pdf,
            currentColumn,
            contentTop,
            columnX,
            schema.name,
            logoData,
          );

          currentColumn = moved.column;
          currentY = moved.y;
        }

        const usedLines = this.drawLine(pdf, line, columnX[currentColumn], currentY, columnWidth);

        currentY += usedLines * lineHeight;
      }

      /*
       * ----------------------------------------------------------
       * SEPARACIÓN ENTRE CANTOS
       * ----------------------------------------------------------
       *
       * Muy pequeña.
       */
      currentY += 1.5;

      /*
       * Si estamos casi al final,
       * preparar la siguiente columna.
       */
      if (currentY > contentBottom - 1) {
        const moved = this.moveToNextColumnOrPage(
          pdf,
          currentColumn,
          contentTop,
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
   * CALCULAR ALTURA DEL CANTO
   * ============================================================
   */
  private calculateSongHeight(
    pdf: jsPDF,
    titleLines: string[],
    lines: Line[],
    columnWidth: number,
    titleLineHeight: number,
    lineHeight: number,
  ): number {
    let height = 0;

    /*
     * Título.
     */
    height += titleLines.length * titleLineHeight;

    /*
     * Separación título/contenido.
     */
    height += 0.5;

    /*
     * Líneas del canto.
     */
    for (const line of lines) {
      this.configureLineStyle(pdf, line);

      const chunks = this.splitPreservingSpaces(pdf, line.text ?? '', columnWidth);

      height += chunks.length * lineHeight;
    }

    /*
     * Separación entre cantos.
     */
    height += 1.5;

    return height;
  }

  /*
   * ============================================================
   * CAMBIAR DE COLUMNA / PÁGINA
   * ============================================================
   */
  private moveToNextColumnOrPage(
    pdf: jsPDF,
    currentColumn: number,
    contentTop: number,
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

    const marginLeft = 9;
    const marginRight = 9;

    /*
     * Logo.
     */
    if (logoData) {
      pdf.addImage(logoData, 'PNG', marginLeft, 4, 25, 10, undefined, 'FAST');
    }

    /*
     * Nombre del esquema.
     */
    pdf.setFont('times', 'normal');
    pdf.setFontSize(15);
    pdf.setTextColor(23, 38, 58);

    if (schemaName) {
      pdf.text(String(schemaName), pageWidth / 2, 11, {
        align: 'center',
      });
    }

    /*
     * Línea dorada.
     */
    pdf.setDrawColor(184, 137, 46);
    pdf.setLineWidth(0.3);

    pdf.line(marginLeft, 17, pageWidth - marginRight, 17);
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
    pdf.setDrawColor(230, 225, 213);
    pdf.setLineWidth(0.2);

    pdf.line(
      9,
      pageHeight - marginBottom - 3,
      pageWidth - marginRight,
      pageHeight - marginBottom - 3,
    );

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(6.5);
    pdf.setTextColor(128, 96, 32);

    pdf.text(String(page), pageWidth - marginRight, pageHeight - marginBottom, {
      align: 'right',
    });
  }

  /*
   * ============================================================
   * CONFIGURAR ESTILO
   * ============================================================
   */
  private configureLineStyle(pdf: jsPDF, line: Line): void {
    switch (line.type) {
      case 'H':
        pdf.setTextColor(184, 137, 46);
        pdf.setFont('courier', 'bold');
        break;

      case 'M':
        pdf.setTextColor(136, 136, 136);
        pdf.setFont('courier', 'normal');
        break;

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
    this.configureLineStyle(pdf, line);

    const text = typeof line.text === 'string' ? line.text : '';

    const chunks = this.splitPreservingSpaces(pdf, text, columnWidth);

    const lineHeight = 3.05;

    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];

      /*
       * Protección contra el error:
       *
       * Invalid arguments passed to jsPDF.text
       *
       * Nunca enviar undefined/null.
       */
      if (
        typeof chunk !== 'string' ||
        typeof x !== 'number' ||
        typeof y !== 'number' ||
        !Number.isFinite(x) ||
        !Number.isFinite(y)
      ) {
        continue;
      }

      /*
       * jsPDF acepta string vacío, pero evitamos
       * dibujarlo innecesariamente.
       */
      if (chunk.length === 0) {
        continue;
      }

      pdf.text(chunk, x, y + i * lineHeight);
    }

    return chunks.length;
  }

  /*
   * ============================================================
   * OBTENER LÍNEAS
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
   * DIVISIÓN CONSERVANDO ESPACIOS
   * ============================================================
   *
   * IMPORTANTE:
   *
   * No usamos trim().
   * No usamos split(' ').
   * No eliminamos espacios iniciales.
   * No eliminamos espacios internos.
   *
   * El texto:
   *
   * "               C7 F  C  Dm  C"
   *
   * conserva exactamente esos espacios.
   */
  private splitPreservingSpaces(pdf: jsPDF, text: string, maxWidth: number): string[] {
    if (typeof text !== 'string') {
      return [''];
    }

    if (text.length === 0) {
      return [''];
    }

    const result: string[] = [];

    let current = '';

    for (const char of text) {
      const candidate = current + char;

      /*
       * Solamente dividir cuando realmente
       * excede el ancho.
       *
       * Los espacios forman parte del texto.
       */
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
       * Palabra demasiado larga.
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
    if (typeof text !== 'string') {
      return 0;
    }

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
