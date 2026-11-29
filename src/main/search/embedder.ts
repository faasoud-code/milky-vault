// "Search by meaning": a small model that runs on your computer turns text into
// 384 numbers (a "vector"). Texts with similar meaning get similar numbers.
// Not Claude and not online: free, private, and offline after the first download.

export interface Embedder {
  /** Name of the model; stored with each vector so a model change triggers re-indexing. */
  readonly model: string
  /** One normalized vector per text (so similarity = dot product). */
  embed(texts: string[]): Promise<Float32Array[]>
}

type FeatureExtractor = (
  texts: string[],
  options: { pooling: 'mean'; normalize: boolean }
) => Promise<{ data: Float32Array; dims: number[] }>

export class LocalEmbedder implements Embedder {
  private extractor: Promise<FeatureExtractor> | null = null

  constructor(
    readonly model: string,
    private cacheDir: string
  ) {}

  private load(): Promise<FeatureExtractor> {
    if (!this.extractor) {
      this.extractor = (async () => {
        // Loaded only when needed: the library is large and starting the app should stay fast.
        const { pipeline, env } = await import('@huggingface/transformers')
        env.cacheDir = this.cacheDir // the model is stored in ~/.config/milky-vault/models
        const extractor = await pipeline('feature-extraction', this.model, { dtype: 'q8' })
        return extractor as unknown as FeatureExtractor
      })()
      // If loading fails (e.g. offline on first run), try again next time.
      this.extractor.catch(() => (this.extractor = null))
    }
    return this.extractor
  }

  async embed(texts: string[]): Promise<Float32Array[]> {
    if (texts.length === 0) return []
    const extractor = await this.load()
    const output = await extractor(texts, { pooling: 'mean', normalize: true })
    const dim = output.dims[output.dims.length - 1]
    return texts.map((_, i) => output.data.slice(i * dim, (i + 1) * dim))
  }
}
