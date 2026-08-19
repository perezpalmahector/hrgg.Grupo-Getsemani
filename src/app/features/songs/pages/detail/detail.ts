import { Component, OnInit, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import html2pdf from 'html2pdf.js';

interface Author {
  name: string;
}

interface Performer {
  name: string;
}

interface Category {
  name: string;
}

interface SongLink {
  linkId: number;
  platformName: string;
  linkUrl: string;
  priority: number;
}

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

interface Song {
  id: number;
  name: string;
  tonality?: string;
  tempo?: number;
  metric?: string;
  capoTasto?: number;
  songlinks?: SongLink[];
  authors: Author[];
  performers?: Performer[];
  categories?: Category[];
  sections: Section[];
  slug: string;
}

@Component({
  selector: 'app-detail',
  standalone: true,
  imports: [],
  templateUrl: './detail.html',
  styleUrl: './detail.scss',
})
export class Detail implements OnInit {
  /*
   * Canción actualmente cargada.
   */
  song = signal<Song | null>(null);

  /*
   * Indica si la canción fue abierta desde:
   *
   * /esquemas/:schemaId/canto/:id
   *
   * o desde:
   *
   * /cantos/:id
   *
   * Si viene desde un esquema, el CSS reduce
   * el espacio superior de la página.
   */
  isFromSchema = signal(false);

  constructor(
    private readonly route: ActivatedRoute,
    private readonly http: HttpClient,
    private readonly sanitizer: DomSanitizer,
  ) {}

  ngOnInit(): void {
    /*
     * =========================================
     * DETECTAR ORIGEN DE LA RUTA
     * =========================================
     *
     * Ruta normal:
     *
     * /cantos/F1984FE6F018
     *
     * Ruta desde esquema:
     *
     * /esquemas/1EAB573A7AC9/canto/6F6117126B07
     *
     * Revisamos la configuración de las rutas
     * que forman parte del ActivatedRoute.
     */

    const routePaths = this.route.snapshot.pathFromRoot
      .map((route) => route.routeConfig?.path)
      .filter((path): path is string => Boolean(path));

    const fromSchema = routePaths.some((path) => path.startsWith('esquemas'));

    this.isFromSchema.set(fromSchema);

    /*
     * =========================================
     * CARGAR CANCIÓN
     * =========================================
     *
     * No usamos snapshot para el parámetro "id"
     * porque Angular puede reutilizar este componente
     * cuando cambia solamente la canción.
     */

    this.route.paramMap.subscribe((params) => {
      const slug = params.get('id');

      if (!slug) {
        console.error('Slug de canción inválido:', slug);

        this.song.set(null);

        return;
      }

      this.loadSong(slug);
    });
  }

  private loadSong(slug: string): void {
    this.http.get<Song[]>('/assets/data/list-songs-detail.json').subscribe({
      next: (data: Song[]) => {
        const selectedSong = data.find((song: Song) => song.slug === slug);

        if (!selectedSong) {
          console.error(`No se encontró la canción con slug ${slug}`);

          this.song.set(null);

          return;
        }

        /*
         * Actualizamos inmediatamente el contenido
         * cuando cambia la URL.
         */
        this.song.set(selectedSong);
      },

      error: (error: unknown) => {
        console.error('Error cargando las canciones:', error);

        this.song.set(null);
      },
    });
  }

  getAuthors(): string {
    const authors = this.song()?.authors;

    if (!authors?.length) {
      return '';
    }

    return authors.map((author: Author) => author.name).join(', ');
  }

  getPerformers(): string {
    const performers = this.song()?.performers;

    if (!performers?.length) {
      return '';
    }

    return performers.map((performer: Performer) => performer.name).join(', ');
  }

  getYoutubeEmbedUrl(): SafeResourceUrl | null {
    const songlinks = this.song()?.songlinks;

    if (!songlinks?.length) {
      return null;
    }

    const youtubeLink = songlinks.find(
      (link: SongLink) =>
        this.isYoutubePlatform(link.platformName) &&
        link.priority === 1 &&
        typeof link.linkUrl === 'string' &&
        link.linkUrl.trim().length > 0,
    );

    if (!youtubeLink) {
      return null;
    }

    const videoId = this.extractYoutubeVideoId(youtubeLink.linkUrl);

    if (!videoId) {
      console.warn('El link de YouTube no contiene un ID de video válido:', youtubeLink.linkUrl);

      return null;
    }

    const embedUrl = `https://www.youtube.com/embed/${encodeURIComponent(videoId)}`;

    return this.sanitizer.bypassSecurityTrustResourceUrl(embedUrl);
  }

  private extractYoutubeVideoId(linkUrl: string): string | null {
    try {
      const url = new URL(linkUrl.trim());

      const hostname = url.hostname.toLowerCase().replace(/^www\./, '');

      /*
       * youtu.be/XXXXXXXXXXX
       */
      if (hostname === 'youtu.be') {
        const videoId = url.pathname.split('/').filter(Boolean)[0];

        return this.isValidYoutubeVideoId(videoId) ? videoId : null;
      }

      /*
       * Solo aceptamos dominios oficiales de YouTube.
       */
      if (
        hostname !== 'youtube.com' &&
        hostname !== 'm.youtube.com' &&
        hostname !== 'music.youtube.com'
      ) {
        return null;
      }

      /*
       * youtube.com/watch?v=XXXXXXXXXXX
       */
      const watchVideoId = url.searchParams.get('v');

      if (watchVideoId && this.isValidYoutubeVideoId(watchVideoId)) {
        return watchVideoId;
      }

      /*
       * youtube.com/shorts/XXXXXXXXXXX
       * youtube.com/embed/XXXXXXXXXXX
       * youtube.com/live/XXXXXXXXXXX
       */
      const pathParts = url.pathname.split('/').filter(Boolean);

      const specialPathIndex = pathParts.findIndex((part: string) =>
        ['shorts', 'embed', 'live'].includes(part.toLowerCase()),
      );

      if (specialPathIndex !== -1) {
        const videoId = pathParts[specialPathIndex + 1];

        return this.isValidYoutubeVideoId(videoId) ? videoId : null;
      }

      return null;
    } catch {
      return null;
    }
  }

  private isValidYoutubeVideoId(videoId: string | undefined): boolean {
    if (!videoId) {
      return false;
    }

    return /^[A-Za-z0-9_-]{11}$/.test(videoId);
  }

  private isYoutubePlatform(platformName: string | undefined): boolean {
    return platformName?.trim().toLowerCase() === 'youtube';
  }

  async exportPdf(): Promise<void> {
    const element = document.getElementById('song-export');

    if (!element) {
      console.error('No existe el elemento #song-export');

      return;
    }

    const songName = this.song()?.name?.trim() || 'canto';

    const filename = `${this.sanitizeFilename(songName)}.pdf`;

    /*
     * Activamos temporalmente el modo PDF.
     */
    element.classList.add('pdf-exporting');

    /*
     * Esperamos dos frames para asegurarnos de que
     * Angular y el navegador hayan aplicado los estilos.
     */
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          resolve();
        });
      });
    });

    const options: any = {
      margin: [8, 8, 8, 8],

      filename: filename,

      image: {
        type: 'jpeg',
        quality: 0.98,
      },

      html2canvas: {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
        windowWidth: element.scrollWidth,
        windowHeight: element.scrollHeight,
      },

      jsPDF: {
        unit: 'mm',
        format: 'letter',
        orientation: 'portrait',
        compress: true,
      },

      pagebreak: {
        mode: ['css', 'legacy'],
      },
    };

    try {
      await html2pdf().set(options).from(element).save();

      console.log('PDF generado correctamente');
    } catch (error: unknown) {
      console.error('Error al generar el PDF:', error);
    } finally {
      /*
       * Quitamos el modo PDF aunque haya ocurrido un error.
       */
      element.classList.remove('pdf-exporting');
    }
  }

  private sanitizeFilename(filename: string): string {
    return filename
      .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .substring(0, 150);
  }
}
