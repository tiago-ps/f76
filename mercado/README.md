# Mercado Fallout 76

Aplicação experimental de catálogo pessoal de anúncios, separada do Arsenal Único.

## Uso
Abra `mercado/index.html` em um servidor HTTPS (por exemplo GitHub Pages, se habilitado). Se Pages estiver ativo na raiz do repositório, o endereço é https://tiago-ps.github.io/f76/mercado/.

1. Selecione uma pasta local ou várias imagens. O suporte à seleção de pasta depende do navegador.
2. Clique em Processar imagens. O OCR usa Tesseract.js, carregado pela internet, com português e inglês.
3. Revise o nome do vendedor e os itens/preços sugeridos. O reconhecimento é heurístico: confira cada campo. Adicione ou remova linhas antes de salvar.
4. Pesquise por item ou jogador, filtre pelo preço máximo e ordene por item, preço, jogador ou data.
5. Abra a captura original nos resultados. Exporte um backup JSON periodicamente.

## Limitações
- Protótipo: ainda não há capturas reais para calibrar a posição do nome, dos itens e dos preços.
- Os dados e imagens ficam no IndexedDB do navegador e não sincronizam entre dispositivos. Limpar os dados do navegador pode apagá-los. O backup inclui imagens.
- A seleção de pasta é manual, não uma vigilância em segundo plano. Não há integração automática com Google Drive ou Google Sheets nesta versão.
- Imagens idênticas já salvas são ignoradas por hash. Anúncios podem ficar desatualizados no jogo.
- A data registrada é a data de importação, não necessariamente a data da captura.
