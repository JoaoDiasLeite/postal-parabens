// API do postal de parabéns — guarda postais e assinaturas no Netlify Blobs.
//
// Rotas:
//   POST   /api/postais                          cria um postal → { id, chave }
//   GET    /api/postais/:id                      lê o postal + assinaturas
//   GET    /api/postais/:id/foto                 foto de capa carregada pelo organizador
//   PATCH  /api/postais/:id                      (organizador) edita / muda a foto / fecha assinaturas
//   POST   /api/postais/:id/assinaturas          adiciona uma assinatura
//   DELETE /api/postais/:id/assinaturas/:sid     (organizador) apaga uma assinatura
//
// O organizador identifica-se com o cabeçalho "x-chave" (a chave secreta
// devolvida quando o postal é criado).

import { getStore } from "@netlify/blobs";

const LIMITES = {
  para: 60,
  idade: 4,
  de: 80,
  mensagem: 600,
  nome: 60,
  texto: 300,
  desenho: 250_000, // tamanho máximo do PNG em base64 (~180 KB)
  foto: 4_000_000, // tamanho máximo do JPEG em base64 (~3 MB)
  assinaturasPorPostal: 300,
};

const FOTOS = ["p0", "pi", "p1", "p2", "p3", "p4", "p5"];

// Aplica a escolha de foto (uma das fotos incluídas ou uma foto carregada).
async function aplicarFoto(store, postal, corpo) {
  if (typeof corpo.fotoDados === "string" && corpo.fotoDados) {
    const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(corpo.fotoDados);
    if (!m) throw new ErroPedido("A foto não é válida (usa JPG ou PNG).");
    if (corpo.fotoDados.length > LIMITES.foto) throw new ErroPedido("A foto é demasiado grande.");
    const bytes = Buffer.from(m[1], "base64");
    await store.set(`fotos/${postal.id}`, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    postal.foto = "propria";
    postal.fotoV = Date.now().toString(36);
  } else if (FOTOS.includes(corpo.foto)) {
    postal.foto = corpo.foto;
  }
}

class ErroPedido extends Error {}

const CORES = ["#2E1B0F", "#7A4E2D", "#A9784A", "#8C6B3F", "#5B3A6B", "#2F4A3A"];

const loja = () => getStore({ name: "postais", consistency: "strong" });

const resposta = (dados, status = 200) =>
  Response.json(dados, { status, headers: { "cache-control": "no-store" } });

const erro = (mensagem, status = 400) => resposta({ erro: mensagem }, status);

function idAleatorio(n) {
  const alfabeto = "abcdefghijkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(bytes, (b) => alfabeto[b % alfabeto.length]).join("");
}

const limpar = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function chaveIgual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function lerCorpo(req) {
  try {
    return await req.json();
  } catch {
    return null;
  }
}

function postalPublico(postal) {
  const { chave, ...resto } = postal;
  return resto;
}

async function listarAssinaturas(store, id) {
  const { blobs } = await store.list({ prefix: `assinaturas/${id}/` });
  blobs.sort((a, b) => a.key.localeCompare(b.key));
  const lidas = await Promise.all(blobs.map((b) => store.get(b.key, { type: "json" })));
  return lidas.filter(Boolean);
}

export default async (req) => {
  const url = new URL(req.url);
  const partes = url.pathname.replace(/^\/api\/?/, "").split("/").filter(Boolean);
  const metodo = req.method.toUpperCase();

  if (partes[0] !== "postais") return erro("Rota desconhecida.", 404);

  const store = loja();

  try {
    // ---------- criar postal ----------
    if (partes.length === 1 && metodo === "POST") {
      const corpo = await lerCorpo(req);
      if (!corpo) return erro("Pedido inválido.");
      const para = limpar(corpo.para, LIMITES.para);
      if (!para) return erro("Indica o nome do aniversariante.");

      const id = idAleatorio(10);
      const chave = idAleatorio(24);
      const postal = {
        id,
        para,
        idade: limpar(String(corpo.idade ?? ""), LIMITES.idade).replace(/\D/g, ""),
        de: limpar(corpo.de, LIMITES.de),
        mensagem: limpar(corpo.mensagem, LIMITES.mensagem),
        foto: "p0",
        fechado: false,
        criadoEm: new Date().toISOString(),
        chave,
      };
      await aplicarFoto(store, postal, corpo);
      await store.setJSON(`postais/${id}`, postal, { onlyIfNew: true });
      return resposta({ id, chave }, 201);
    }

    const id = (partes[1] || "").replace(/[^a-z0-9]/g, "");
    if (!id) return erro("Postal não indicado.", 404);

    const postal = await store.get(`postais/${id}`, { type: "json" });
    if (!postal) return erro("Este postal não existe.", 404);

    const eOrganizador = chaveIgual(req.headers.get("x-chave") || "", postal.chave);

    // ---------- foto carregada ----------
    if (partes.length === 3 && partes[2] === "foto" && metodo === "GET") {
      const foto = postal.foto === "propria" ? await store.get(`fotos/${id}`, { type: "arrayBuffer" }) : null;
      if (!foto) return erro("Sem foto.", 404);
      return new Response(foto, {
        headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=31536000, immutable" },
      });
    }

    // ---------- ler postal ----------
    if (partes.length === 2 && metodo === "GET") {
      const assinaturas = await listarAssinaturas(store, id);
      return resposta({ ...postalPublico(postal), organizador: eOrganizador, assinaturas });
    }

    // ---------- editar / fechar postal ----------
    if (partes.length === 2 && metodo === "PATCH") {
      if (!eOrganizador) return erro("Só o organizador pode alterar o postal.", 403);
      const corpo = await lerCorpo(req);
      if (!corpo) return erro("Pedido inválido.");
      if ("para" in corpo) {
        const para = limpar(corpo.para, LIMITES.para);
        if (para) postal.para = para;
      }
      if ("idade" in corpo) postal.idade = limpar(String(corpo.idade ?? ""), LIMITES.idade).replace(/\D/g, "");
      if ("de" in corpo) postal.de = limpar(corpo.de, LIMITES.de);
      if ("mensagem" in corpo) postal.mensagem = limpar(corpo.mensagem, LIMITES.mensagem);
      if ("fechado" in corpo) postal.fechado = Boolean(corpo.fechado);
      await aplicarFoto(store, postal, corpo);
      await store.setJSON(`postais/${id}`, postal);
      return resposta(postalPublico(postal));
    }

    // ---------- assinar ----------
    if (partes.length === 3 && partes[2] === "assinaturas" && metodo === "POST") {
      if (postal.fechado) return erro("As assinaturas deste postal já foram fechadas.", 403);
      const corpo = await lerCorpo(req);
      if (!corpo) return erro("Pedido inválido.");

      const nome = limpar(corpo.nome, LIMITES.nome);
      const texto = limpar(corpo.texto, LIMITES.texto);
      const desenho = typeof corpo.desenho === "string" ? corpo.desenho : "";
      const cor = CORES.includes(corpo.cor) ? corpo.cor : CORES[0];

      if (!nome) return erro("Escreve o teu nome.");
      if (desenho && !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(desenho))
        return erro("A assinatura desenhada não é válida.");
      if (desenho.length > LIMITES.desenho) return erro("A assinatura desenhada é demasiado grande.");
      if (!desenho && !texto) return erro("Desenha a tua assinatura ou escreve uma mensagem.");

      const { blobs } = await store.list({ prefix: `assinaturas/${id}/` });
      if (blobs.length >= LIMITES.assinaturasPorPostal) return erro("Este postal já está cheio.", 403);

      const sid = `${Date.now().toString(36).padStart(9, "0")}-${idAleatorio(6)}`;
      const assinatura = { id: sid, nome, texto, desenho, cor, criadoEm: new Date().toISOString() };
      await store.setJSON(`assinaturas/${id}/${sid}`, assinatura);
      return resposta(assinatura, 201);
    }

    // ---------- apagar assinatura ----------
    if (partes.length === 4 && partes[2] === "assinaturas" && metodo === "DELETE") {
      if (!eOrganizador) return erro("Só o organizador pode apagar assinaturas.", 403);
      const sid = partes[3].replace(/[^a-z0-9-]/g, "");
      await store.delete(`assinaturas/${id}/${sid}`);
      return resposta({ apagada: sid });
    }

    return erro("Rota desconhecida.", 404);
  } catch (e) {
    if (e instanceof ErroPedido) return erro(e.message);
    console.error(e);
    return erro("Ocorreu um erro no servidor. Tenta novamente.", 500);
  }
};

export const config = { path: "/api/*" };
