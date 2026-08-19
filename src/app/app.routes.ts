import { Routes } from '@angular/router';
import { PublicLayout } from './layout/public-layout/public-layout/public-layout';

export const routes: Routes = [
  {
    path: '',
    component: PublicLayout,

    children: [
      // =====================================================
      // INICIO
      // =====================================================

      {
        path: '',
        loadComponent: () => import('./features/home/pages/home/home').then((m) => m.Home),
      },

      // =====================================================
      // CANTOS
      // =====================================================

      {
        path: 'cantos',
        loadComponent: () => import('./features/songs/pages/list/list').then((m) => m.List),
      },

      {
        path: 'cantos/:id',
        loadComponent: () => import('./features/songs/pages/detail/detail').then((m) => m.Detail),
      },

      // =====================================================
      // ESQUEMAS
      // =====================================================

      {
        path: 'esquemas',

        children: [
          // -------------------------------------------------
          // LISTADO DE ESQUEMAS
          // /esquemas
          // -------------------------------------------------

          {
            path: '',
            loadComponent: () =>
              import('./features/songs/pages/schemas/pages/list/list').then((m) => m.List),
          },

          {
            path: 'createschema',
            loadComponent: () =>
              import('./features/songs/pages/schemas/pages/create/create').then((m) => m.Create),
          },

          // -------------------------------------------------
          // DETALLE DEL ESQUEMA
          // /esquemas/:slug
          // -------------------------------------------------

          {
            path: ':slug',

            loadComponent: () =>
              import('./features/songs/pages/schemas/pages/detail/detail').then((m) => m.Detail),

            children: [
              // ---------------------------------------------
              // CANTO DENTRO DEL ESQUEMA
              // /esquemas/:slug/canto/:id
              // ---------------------------------------------

              {
                path: 'canto/:id',

                loadComponent: () =>
                  import('./features/songs/pages/detail/detail').then((m) => m.Detail),
              },
            ],
          },
        ],
      },

      // =====================================================
      // RECURSOS
      // =====================================================

      {
        path: 'recursos',
        loadComponent: () =>
          import('./features/resources/pages/resources/resources').then((m) => m.Resources),
      },

      // =====================================================
      // SERVICIOS
      // =====================================================

      {
        path: 'servicios',
        loadComponent: () =>
          import('./features/services/pages/services/services').then((m) => m.Services),
      },

      // =====================================================
      // NOSOTROS
      // =====================================================

      {
        path: 'nosotros',
        loadComponent: () => import('./features/about/pages/about/about').then((m) => m.About),
      },

      // =====================================================
      // CONTACTO
      // =====================================================

      {
        path: 'contacto',
        loadComponent: () =>
          import('./features/contact/pages/contact/contact').then((m) => m.Contact),
      },

      // =====================================================
      // ACCEDER
      // =====================================================

      {
        path: 'acceder',
        loadComponent: () => import('./features/auth/login/login').then((m) => m.Login),
      },

      // =====================================================
      // REGISTRO
      // =====================================================

      {
        path: 'registro',
        loadComponent: () => import('./features/auth/register/register').then((m) => m.Register),
      },
    ],
  },

  // =======================================================
  // RUTA NO ENCONTRADA
  // =======================================================

  {
    path: '**',
    redirectTo: '',
  },
];
