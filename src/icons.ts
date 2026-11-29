import type { Config } from './config';

/** Builds <img> tags for UI icons from config, or falls back to text when an icon is off or missing. */
export class Icons {
  constructor(private cfg: Config) {}

  private src(file: string | undefined): string | null {
    if (!this.cfg.icons.enabled || !file) return null;
    return `${import.meta.env.BASE_URL}icons/${file}`;
  }

  private img(file: string | undefined, alt: string, size: number, fallback: string): string {
    const src = this.src(file);
    if (!src) return fallback;
    return `<img class="ico" src="${src}" alt="${alt}" width="${size}" height="${size}" draggable="false">`;
  }

  /** A named UI icon (pause, cash, ...). */
  ui(name: string, alt: string, fallback = '', large = false): string {
    return this.img(this.cfg.icons.files[name], alt, large ? this.cfg.icons.largeSize : this.cfg.icons.size, fallback);
  }

  store(store: string, large = true): string {
    return this.img(this.cfg.icons.stores[store], store, large ? this.cfg.icons.largeSize : this.cfg.icons.size, '');
  }

  upgrade(id: string): string {
    return this.img(this.cfg.icons.upgrades[id], '', this.cfg.icons.largeSize + 8, '');
  }
}
