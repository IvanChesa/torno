import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Meta, Title } from '@angular/platform-browser';
import { provideRouter, TitleStrategy } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { SeoService } from './core/seo.service';
import { SITE_CONFIG } from './core/site.config';
import { HOME_CONTENT } from './pages/home/home.content';

// Las rutas de PLAN §2 con el SEO de cada una (SeoService hace de TitleStrategy).
describe('rutas y SEO', () => {
  let harness: RouterTestingHarness;
  const meta = (name: string) => TestBed.inject(Meta).getTag(`name="${name}"`)?.content;
  const canonical = () =>
    TestBed.inject(DOCUMENT).head.querySelector('link[rel="canonical"]')?.getAttribute('href');

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), { provide: TitleStrategy, useClass: SeoService }],
    });
    harness = await RouterTestingHarness.create();
  });

  it('portada: título, descripción del sitio, canonical e indexable', async () => {
    await harness.navigateByUrl('/');
    expect(TestBed.inject(Title).getTitle()).toBe('Torno');
    expect(meta('description')).toBe(SITE_CONFIG.description);
    expect(meta('robots')).toBe('index, follow');
    expect(canonical()).toBe('https://torno.ivanchesa.com/');
    // El h1: la marca (oculta, para los lectores de pantalla) y el titular («Marfil», fase 11).
    expect(
      harness.routeNativeElement?.querySelector('h1')?.textContent?.replace(/\s+/g, ' ').trim(),
    ).toBe(`Torno: ${HOME_CONTENT.title.join(' ')}`);
    // Para compartir (D18): Open Graph con la imagen absoluta y la tarjeta grande.
    const og = (property: string) => TestBed.inject(Meta).getTag(`property="${property}"`)?.content;
    expect(og('og:title')).toBe('Torno');
    expect(og('og:url')).toBe('https://torno.ivanchesa.com/');
    expect(og('og:image')).toMatch(/^https:\/\/torno\.ivanchesa\.com\/media\/og[^/]*\.jpg$/);
    expect(og('og:locale')).toBe('es_ES');
    expect(meta('twitter:card')).toBe('summary_large_image');
  });

  it('/sobre-el-proyecto: su título y su descripción', async () => {
    await harness.navigateByUrl('/sobre-el-proyecto');
    expect(TestBed.inject(Title).getTitle()).toBe('Sobre el proyecto · Torno');
    expect(meta('description')).toContain('Cómo está hecho Torno');
    expect(meta('robots')).toBe('index, follow');
    expect(canonical()).toBe('https://torno.ivanchesa.com/sobre-el-proyecto');
  });

  it('/sobre-el-proyecto: «Autor» enlaza la ficha de Torno en la web del autor, en la misma pestaña', async () => {
    await harness.navigateByUrl('/sobre-el-proyecto');
    const enlaces = [
      ...(harness.routeNativeElement?.querySelectorAll('[aria-labelledby="autor"] .prose a') ?? []),
    ];
    const ficha = enlaces.find((a) => a.getAttribute('href') === SITE_CONFIG.author.projectUrl);
    expect(ficha?.textContent?.trim()).toBe('La ficha de Torno en su web');
    expect(ficha?.hasAttribute('target')).toBe(false);
    expect(enlaces.map((a) => a.getAttribute('href'))).toEqual([
      SITE_CONFIG.author.url,
      SITE_CONFIG.author.projectUrl,
      SITE_CONFIG.author.contactUrl,
      SITE_CONFIG.repoUrl,
    ]);
  });

  it.each(['/404', '/una-ruta-que-no-existe'])(
    '%s: página de error con noindex y sin canonical',
    async (url) => {
      await harness.navigateByUrl('/sobre-el-proyecto');
      await harness.navigateByUrl(url);
      expect(TestBed.inject(Title).getTitle()).toBe('Página no encontrada · Torno');
      expect(meta('robots')).toBe('noindex');
      expect(canonical()).toBeUndefined();
    },
  );
});
