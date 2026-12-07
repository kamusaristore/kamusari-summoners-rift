# Administração do Riftbound

Endereço oficial: https://kamusaristore.github.io/kamusari-summoners-rift/admin.html

Entre com a conta Google de administrador. O cargo vem do mesmo cadastro protegido da liga de One Piece; nenhum jogador recebe esse cargo por se cadastrar. O menu Administração aparece apenas depois da verificação. O rodapé oferece Acesso da organização para entrar. Cada leitura privada e cada alteração é verificada no servidor e no banco.

## Cadastrar resultados

1. Importar CSV: selecione o arquivo exportado do Riftbound Gaming Network.
2. Informe a data: a semana é calculada a partir do início da temporada, preservando a sequência mesmo sem torneios em alguma semana. O dia da dupla é sugerido automaticamente; pode ser ajustado em datas excepcionais. Confira os nomes e as associações dos jogadores. Os Riot IDs confirmados identificam as próximas importações.
3. Salve o rascunho. Use Ver prévia para conferir o ranking sem alterar o público.
4. Publicar no ranking mostra a comparação dos PDL. Confirme para atualizar o site oficial.

Também é possível cadastrar manualmente, corrigir ou cancelar torneios, consultar os dois dias na matriz, cadastrar temporadas, baixar backups e restaurar versões como rascunho. A planilha original fica preservada como arquivo; novos resultados são cadastrados aqui, sem sincronização de volta para a planilha.

## Regras preservadas

Vitória +40 PDL; derrota −15; empate 0; campeão +5. Mínimo de seis participantes. Só o maior PDL da dupla semanal conta, incluindo o bônus de campeão daquele resultado. O total não fica negativo depois de cada semana. Os dois dias permanecem no histórico. O CSV é lido pelo Record de vitórias–derrotas–empates, e não dividindo Score por três.

Migração inicial em 07/12/2026: 37 jogadores, 14 torneios, 151 resultados, todos os totais iguais à origem. Seis alertas herdados permanecem visíveis para revisão; campeões sem correspondência e empates desconhecidos não foram inventados. O CSV fornecido como exemplo não foi cadastrado como torneio sem uma data real.

## Manutenção e isolamento

Prévia privada: https://kamusari-riftbound-testes.arkros.chatgpt.site/admin.html. Ela tem seu próprio banco. Mudanças novas devem ser experimentadas lá e promovidas somente depois da aprovação de Gustavo.

Produção usa o projeto Supabase Kamusari Jogadores, função `rift-admin` e tabelas `ranking_private.rift_revisions`/`rift_publication`, separadas das do One Piece. As revisões são imutáveis, com controle de concorrência; publicação é atômica. `rift_public_state` expõe apenas a projeção publicada. Rascunhos, CSV original e arquivos da migração ficam privados. A função Edge valida a sessão com Auth e consulta `ranking_is_admin`; o banco repete a autorização. Nenhuma chave secreta fica no frontend.

Login usa PKCE e a sessão existente da liga. URL de retorno permitida: o `admin.html` oficial exato. Biblioteca Supabase 2.120.0 incluída com licença. `rift-admin.schema.sql` documenta a migração aplicada. Implantar a função com `rift-admin.edge.mjs` e `domain.mjs`; `verify_jwt=false` porque a própria função valida o usuário no servidor Auth (inclusive tokens atuais), sem conceder acesso anônimo. Não remover essas verificações.

Validação: 21 testes de regras/migração/perfil na versão aprovada, cinco testes adicionais do servidor de autorização, testes SQL transacionais de usuário comum/admin, rascunho, publicação e concorrência, além de chamadas HTTP anônimas. Os testes SQL desfazem todas as mudanças. `node --test rift-auth.test.mjs player-stats.test.cjs calendar-week.test.mjs` executa os testes locais desta adaptação.

A dupla semanal do Riftbound é **quinta-feira (dia 1) e sábado (dia 2)**, contando somente o melhor resultado da dupla. Por exemplo, 03/12 e 05/12 são semana 10; 10/12 e 12/12 são semana 11. Datas antigas de torneios excepcionais são preservadas.
