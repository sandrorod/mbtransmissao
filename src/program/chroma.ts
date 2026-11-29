import type { ChromaKey } from '../types/studio';

const VERTEX = `attribute vec2 p; varying vec2 uv; void main(){ uv = vec2((p.x + 1.0) / 2.0, (1.0 - p.y) / 2.0); gl_Position = vec4(p, 0.0, 1.0); }`;
// Distância de cor em RGB: funciona para qualquer fundo (verde, azul, branco, preto…), não só tela verde.
// A borda do objeto é uma MISTURA dele com o fundo (o contorno da imagem original é suavizado). Baixar só o
// alfa deixava esse RGB misturado à vista = auréola da cor removida em volta do objeto ("borda verde"). Aqui,
// nos pixels de borda (alfa entre 0 e 1), a parte do fundo é descontada do RGB: cor = (c - key*(1-a)) / a,
// que é a cor do objeto puro de onde saiu a mistura. Fica dentro de 0..1 e volta pré-multiplicada pelo alfa
// (o contexto usa premultipliedAlpha), então o resultado é c - key*(1-a).
const FRAGMENT = `precision mediump float;
uniform sampler2D tex; uniform vec3 key; uniform float similarity; uniform float smoothness; varying vec2 uv;
void main(){
  vec4 c = texture2D(tex, uv);
  float d = distance(c.rgb, key);
  float a = smoothstep(similarity, similarity + smoothness, d);
  vec3 rgb = clamp(c.rgb - key * (1.0 - a), 0.0, 1.0); // mesma conta de unmixKey (testada)
  gl_FragColor = vec4(rgb, a);
}`;

/**
 * A mesma conta da borda que o shader faz, em JavaScript, para poder ser testada: dado o pixel da imagem, a
 * cor removida e o alfa já calculado, devolve o RGB sem a parte do fundo (pré-multiplicado pelo alfa, como o
 * shader entrega). Alfa 1 = pixel do objeto, não mexe; alfa 0 = fundo, vira preto transparente.
 */
export const unmixKey = (pixel: [number, number, number], key: [number, number, number], alpha: number): [number, number, number] =>
  pixel.map((v, i) => Math.min(1, Math.max(0, v - key[i] * (1 - alpha)))) as [number, number, number];

export const hexToRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

/**
 * Um único contexto WebGL para todo o chroma do app. Antes cada widget (no Programa e na Prévia, além dos editores)
 * abria o seu; o Chromium aguenta ~16 e, passando disso, derruba o mais antigo sem avisar. O widget daquele contexto
 * voltava a aparecer COM o fundo verde. Se o contexto cair mesmo assim, é recriado no próximo quadro.
 */
class SharedKeyer {
  canvas: HTMLCanvasElement | null = null;
  gl: WebGLRenderingContext | null = null;
  uniforms: Record<string, WebGLUniformLocation | null> = {};

  ready(): WebGLRenderingContext | null {
    if (this.gl && !this.gl.isContextLost()) return this.gl;
    this.canvas = document.createElement('canvas');
    // preserveDrawingBuffer: o resultado é copiado na hora, mas assim a cópia nunca pega o buffer já limpo.
    const gl = this.canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, preserveDrawingBuffer: true });
    this.gl = gl;
    if (!gl) return null;
    const shader = (type: number, source: string) => {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, source);
      gl.compileShader(sh);
      return sh;
    };
    const program = gl.createProgram()!;
    gl.attachShader(program, shader(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, 'p');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    for (const name of ['key', 'similarity', 'smoothness']) this.uniforms[name] = gl.getUniformLocation(program, name);
    return gl;
  }
}

const shared = new SharedKeyer();

/** Remove a cor de fundo na placa de vídeo (WebGL), quadro a quadro. O resultado fica no canvas próprio de cada um. */
export class ChromaKeyer {
  readonly canvas = document.createElement('canvas');
  private ctx = this.canvas.getContext('2d');

  /** Imagem com o fundo transparente (ou null se a placa de vídeo não estiver disponível: aí NÃO desenhe a original). */
  process(source: TexImageSource, chroma: ChromaKey): HTMLCanvasElement | null {
    const width = (source as HTMLVideoElement).videoWidth || (source as HTMLCanvasElement).width;
    const height = (source as HTMLVideoElement).videoHeight || (source as HTMLCanvasElement).height;
    if (!width || !height || !this.ctx) return null;
    const gl = shared.ready();
    if (!gl || !shared.canvas) return null;
    try {
      if (shared.canvas.width !== width || shared.canvas.height !== height) {
        shared.canvas.width = width;
        shared.canvas.height = height;
      }
      gl.viewport(0, 0, width, height);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.uniform3fv(shared.uniforms.key, hexToRgb(chroma.color));
      gl.uniform1f(shared.uniforms.similarity, chroma.similarity);
      gl.uniform1f(shared.uniforms.smoothness, chroma.smoothness);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (gl.isContextLost()) return null;
      if (this.canvas.width !== width || this.canvas.height !== height) {
        this.canvas.width = width;
        this.canvas.height = height;
      } else this.ctx.clearRect(0, 0, width, height);
      this.ctx.drawImage(shared.canvas, 0, 0);
      return this.canvas;
    } catch {
      return null;
    }
  }

  dispose(): void {
    // O contexto é compartilhado: só o resultado deste é liberado.
    this.canvas.width = 0;
    this.canvas.height = 0;
  }
}
