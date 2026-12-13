import { SimuladoItem } from '../types';
import q01CartazAgua from '../assets/simulado-fgv2024/q01-cartaz-agua.svg';
import q16TemposMediana from '../assets/simulado-fgv2024/q16-tempos-mediana.svg';

/**
 * Simulado completo FGV 2024 — Investigador de Polícia I, Edital
 * nº 04/2024 (anterior e encerrado), caderno Tipo 1 (Branca), 70
 * questões, prova aplicada em 26/01/2025.
 *
 * Importado em 13/12/2026 do caderno e do gabarito oficial definitivo
 * públicos da prova (documentos oficiais PCMG/FGV; página oficial:
 * https://conhecimento.fgv.br/concursos/pcmg24/04). Nenhuma questão,
 * alternativa ou gabarito inventados; nenhum conteúdo pago/comentado
 * de terceiros. Questão 59 consta anulada (*) no gabarito oficial
 * definitivo do Tipo 1: entra marcada como anulada, fora da correção.
 * Questões 1 (cartaz) e 16 (ilustração) trazem recortes otimizados
 * das imagens do caderno original, exibidos dentro da própria questão.
 */
export const SIMULADO_FGV2024_ID = 'sim-pcmg-fgv2024-tipo1';

export function buildSimuladoFgv2024(): SimuladoItem {
  return {
    id: SIMULADO_FGV2024_ID,
    title: 'Simulado completo FGV 2024 — Investigador (Tipo 1, 70 questões)',
    dataCriacao: '2026-12-13',
    status: 'pending',
    source: 'demonstracao',
    totalQuestions: 70,
    questoes: [
      {
            "id": "fgv2024-q01",
            "materia": "Língua Portuguesa",
            "enunciado": "Questão 1 — Analise o cartaz a seguir. Sobre o cartaz acima, assinale a afirmativa correta.",
            "imagem": { "src": q01CartazAgua, "alt": "Cartaz da prova: título Água é VIDA. Texto: Neste Dia Mundial da Água, lembre-se de dar valor a ela que te sustenta. Beba muita água e evite desperdícios! Abaixo, água em forma de coração com borboleta, flor e beija-flor, uma garrafa ao pé do cartaz e a legenda 22 de Março, Dia Mundial da Água.", "legenda": "Cartaz da questão 1 — recorte do caderno oficial Tipo 1." },
            "opcoes": [
                  "Todas as frases do cartaz estão gramaticalmente corretas.",
                  "A frase “que te sustenta” tem valor conclusivo, em relação à frase anterior.",
                  "“Beba muita água e evite desperdícios” é um conselho de valor medicinal.",
                  "Pela presença da garrafa ao pé do cartaz, nota-se que a água referida é a água mineral.",
                  "A presença da borboleta, do beija-flor e da própria flor documentam a vida sustentada pela água."
            ],
            "respostaCorreta": 4,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa E."
      },
      {
            "id": "fgv2024-q02",
            "materia": "Língua Portuguesa",
            "enunciado": "Questão 2 — Assinale a opção que apresenta a frase que documenta a linguagem figurada.",
            "opcoes": [
                  "Serviço sem pagamento é castigo.",
                  "Nosso objetivo é dominar o mundo, como a Microsoft.",
                  "Pior do que não ter dinheiro é ter dinheiro em excesso.",
                  "Um povo só se deixa guiar quando lhe apontam um futuro.",
                  "O homem esquece mais facilmente a morte do pai que a perda do patrimônio."
            ],
            "respostaCorreta": 1,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa B."
      },
      {
            "id": "fgv2024-q03",
            "materia": "Língua Portuguesa",
            "enunciado": "Questão 3 — Assinale a opção que indica o texto classificado como descritivo.",
            "opcoes": [
                  "Seja feliz!",
                  "A riqueza é a felicidade na Terra.",
                  "Trabalhe sempre e muito e ficará rico.",
                  "Nunca deixe para hoje o que pode fazer amanhã.",
                  "Trabalhei muito, economizei bastante, fiquei rico."
            ],
            "respostaCorreta": 1,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa B."
      },
      {
            "id": "fgv2024-q04",
            "materia": "Língua Portuguesa",
            "enunciado": "Questão 4 — Assinale a frase que está expressa em discurso indireto.",
            "opcoes": [
                  "O capital é trabalho roubado.",
                  "Fazer bons negócios é ver primeiro que os demais.",
                  "Quer que seus negócios continuem bem? Faça-os você.",
                  "Já foi dito que dinheiro disponível é uma lâmpada de Aladim.",
                  "Quando o assunto é dinheiro, todos os homens pertencem à mesma religião."
            ],
            "respostaCorreta": 3,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa D."
      },
      {
            "id": "fgv2024-q05",
            "materia": "Língua Portuguesa",
            "enunciado": "Questão 5 — Os adjetivos em Língua Portuguesa expressam estados, qualidades, características e relações; assinale a opção em que o adjetivo sublinhado mostra um estado.",
            "opcoes": [
                  "País feliz.",
                  "Homem alto.",
                  "Mesa arranhada.",
                  "Produto importado.",
                  "Discurso presidencial."
            ],
            "respostaCorreta": 2,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa C."
      },
      {
            "id": "fgv2024-q06",
            "materia": "Língua Portuguesa",
            "enunciado": "Questão 6 — Em todas as frases a seguir foi indicada uma inferência, ou seja, algo que pode ser deduzido da leitura. Assinale a opção que apresenta a frase em que a dedução é inadequada.",
            "opcoes": [
                  "O Flamengo ganhou o campeonato mundial. / O time do Flamengo é magnífico.",
                  "As mulheres já podem servir nas Forças Armadas. / As mulheres mostram ascensão na sociedade.",
                  "Muita gente no Rio de Janeiro vive nas favelas. / As favelas do Rio são lugares aprazíveis.",
                  "Uma multidão atacou o supermercado de alimentos. / O país atravessa uma crise social.",
                  "A temperatura no estádio atingiu 40 graus. / O futebol devia alterar alguns horários de partidas."
            ],
            "respostaCorreta": 2,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa C."
      },
      {
            "id": "fgv2024-q07",
            "materia": "Língua Portuguesa",
            "enunciado": "Questão 7 — Observe o seguinte ato comunicativo: O gerente da loja pegou o cartaz feito pela empresa de publicidade contratada e o colocou na entrada da loja. A promessa de preços mais baixos deveria atrair clientes, promessa essa ajudada pelas belas imagens das camisas. Sobre esse ato, assinale a afirmativa inadequada.",
            "opcoes": [
                  "O emissor do cartaz é o gerente da loja.",
                  "A mensagem do cartaz é de tipo publicitário.",
                  "O código empregado é feito de palavras e imagens.",
                  "Os receptores pretendidos são possíveis clientes.",
                  "Preços mais baixos são argumento para a venda."
            ],
            "respostaCorreta": 0,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa A."
      },
      {
            "id": "fgv2024-q08",
            "materia": "Língua Portuguesa",
            "enunciado": "Questão 8 — Nas frases abaixo, o termo sublinhado foi substituído por outro termo, indicado ao final da frase. Assinale a opção em que esse novo termo é intensificador do anterior.",
            "opcoes": [
                  "Ela ficou magra após a dieta. / abatida.",
                  "Ele se separou da esposa. / abandonou.",
                  "As páginas do livro grudaram. / se uniram.",
                  "Após o acidente, ela ficou pálida. / apavorada.",
                  "O aluno rabiscou as páginas do livro. / escreveu."
            ],
            "respostaCorreta": 1,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa B."
      },
      {
            "id": "fgv2024-q09",
            "materia": "Língua Portuguesa",
            "enunciado": "Questão 9 — As frases a seguir tentam tornar suas informações mais precisas. A forma de fazer isso que não está corretamente indicada, é:",
            "opcoes": [
                  "As medidas propostas – redução de impostos, demissão de funcionários, abandono de projetos – não foram bem recebidas / enumeração.",
                  "Nesse nosso imenso país – quatorze vezes maior que a França – os casos de escravidão são raríssimos / elemento informativo acidental.",
                  "Três mil e cem de pessoas manifestaram seu protesto / quantificação precisa.",
                  "O empresário Henry Ford defendia a divisão de tarefas / o emprego de nomes próprios.",
                  "Não se trata das importações, mas das exportações / utilização de palavras de sentido próximo."
            ],
            "respostaCorreta": 4,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa E."
      },
      {
            "id": "fgv2024-q10",
            "materia": "Língua Portuguesa",
            "enunciado": "Questão 10 — Procurando reduzir a extensão dos textos, em todas as frases abaixo as orações substantivas sublinhadas foram substituídas por substantivos. Assinale a opção em que isso foi feito de forma adequada.",
            "opcoes": [
                  "Quem não escuta é feliz. / o surdo-mudo.",
                  "Quem vive sozinho não conversa. / o solitário.",
                  "Quem não se casou perde tempo na vida. / o viúvo.",
                  "Quem vive pedindo na rua se vicia. / o desempregado.",
                  "Quem vive de herança pode descansar. / o preguiçoso."
            ],
            "respostaCorreta": 1,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa B."
      },
      {
            "id": "fgv2024-q11",
            "materia": "Raciocínio Lógico-Matemático",
            "enunciado": "Questão 11 — Durante uma operação da polícia civil para investigar fraudes fiscais, constatou-se que, em uma amostra de 600 documentos analisados, 55% apresentaram indícios de irregularidades. Ao examinar mais detalhadamente esses documentos com indícios, apurou-se que 30% dos valores neles declarados foram fraudados. Além disso, desses valores fraudulentos, um terço correspondeu a fraudes envolvendo notas “frias” emitidas por empresas fictícias. Com base nessas informações, o número total de documentos analisados que apresentaram indícios e que envolvem fraudes relacionadas a notas “frias” emitidas por empresas fictícias é",
            "opcoes": [
                  "30.",
                  "32.",
                  "33.",
                  "35.",
                  "36."
            ],
            "respostaCorreta": 2,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa C."
      },
      {
            "id": "fgv2024-q12",
            "materia": "Raciocínio Lógico-Matemático",
            "enunciado": "Questão 12 — Uma delegacia recebeu, no mês de dezembro de 2024, denúncias relacionadas a três tipos de crimes: roubo, fraude eletrônica e tráfico de drogas. Após uma triagem, constatou-se que: • 44% das denúncias são sobre roubos; • 36% das denúncias são sobre fraudes eletrônicas; • 20% das denúncias são sobre tráfico de drogas. Historicamente, sabe-se que 30% das denúncias contra fraudes eletrônicas são improcedentes, assim como 10% das denúncias contra roubo e 20% das denúncias contra tráfico de drogas. Se uma denúncia é escolhida ao acaso, a probabilidade de ela ser contra roubo, sabendo-se que é uma denúncia procedente, é de aproximadamente",
            "opcoes": [
                  "50%.",
                  "49%.",
                  "48%.",
                  "47%.",
                  "46%."
            ],
            "respostaCorreta": 1,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa B."
      },
      {
            "id": "fgv2024-q13",
            "materia": "Raciocínio Lógico-Matemático",
            "enunciado": "Questão 13 — A polícia civil recebeu um relatório sobre o número de ocorrências registradas em uma delegacia ao longo de um mês. A tabela a seguir apresenta dados parciais sobre as quantidades de ocorrências e o número de casos solucionados para diferentes tipos de crimes: Tipo de Crime Ocorrências Casos Solucionados Roubo 180 135 Tráfico de Drogas 45 Estelionato 120 Lesão Corporal 30 Sabendo-se que a proporção de casos solucionados em relação às ocorrências é a mesma para cada tipo de crime, pode-se concluir corretamente que as ocorrências de roubo, com relação ao total de ocorrências registradas, correspondem a",
            "opcoes": [
                  "45%.",
                  "48%.",
                  "50%.",
                  "54%.",
                  "55%."
            ],
            "respostaCorreta": 0,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa A."
      },
      {
            "id": "fgv2024-q14",
            "materia": "Raciocínio Lógico-Matemático",
            "enunciado": "Questão 14 — Em uma investigação, a quantidade de policiais trabalhando é inversamente proporcional ao tempo necessário para a sua conclusão. Se houvesse apenas três policiais desde o início da investigação, o tempo para a sua conclusão seria de 20 dias. A inclusão de um policial a mais no início da investigação permitiria que a conclusão do trabalho fosse antecipada em",
            "opcoes": [
                  "um dia.",
                  "dois dias.",
                  "três dias.",
                  "quatro dias.",
                  "cinco dias."
            ],
            "respostaCorreta": 4,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa E."
      },
      {
            "id": "fgv2024-q15",
            "materia": "Raciocínio Lógico-Matemático",
            "enunciado": "Questão 15 — Uma delegacia de polícia está investigando uma série de quatro ataques a caixas eletrônicos ocorridos em diferentes localidades da cidade. Os policiais que conduzem a investigação identificaram que os criminosos aparentemente seguem um padrão de ataque baseado em dias específicos e em distâncias da delegacia. O histórico dos ataques é o seguinte: • 1º ataque: domingo, dia 1º de dezembro, a 5 km da delegacia. • 2º ataque: terça-feira, dia 3 de dezembro, a 6 km da delegacia. • 3º ataque: sexta-feira, dia 6 de dezembro, a 8 km da delegacia. • 4º ataque: terça-feira, dia 10 de dezembro, a 11 km da delegacia. Com base no padrão identificado, provavelmente o próximo ataque, se ocorrer, acontecerá",
            "opcoes": [
                  "na sexta-feira, dia 13 de dezembro, a 13 km da delegacia.",
                  "no sábado, dia 14 de dezembro, a 15 km da delegacia.",
                  "no sábado, dia 15 de dezembro, a 16 km da delegacia.",
                  "no domingo, dia 15 de dezembro, a 15 km da delegacia.",
                  "no domingo, dia 16 de dezembro, a 14 km da delegacia."
            ],
            "respostaCorreta": 3,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa D."
      },
      {
            "id": "fgv2024-q16",
            "materia": "Raciocínio Lógico-Matemático",
            "enunciado": "Questão 16 — Um policial civil está analisando os tempos de resposta de diferentes equipes em várias ocorrências. Ele solicitou a coleta dos tempos de resposta de oito patrulhas, em minutos, e recebeu um relatório com tais registros e a mediana, já calculada, do conjunto de valores. No entanto, ao ler o relatório, percebeu que um dos valores estava ilegível, como ilustrado a seguir. Com base nos dados fornecidos, ele conseguiu recuperar o valor ilegível e, com isso, calculou, corretamente, a média desse conjunto de valores. O valor que o policial obteve para a média foi",
            "imagem": { "src": q16TemposMediana, "alt": "Quadro da prova com os tempos de resposta: Patrulha 1, 22 minutos; Patrulha 2, 30 minutos; Patrulha 3, 26 minutos; Patrulha 4, 25 minutos; Patrulha 5, valor ilegível; Patrulha 6, 34 minutos; Patrulha 7, 29 minutos; Patrulha 8, 24 minutos. Mediana: 27 minutos.", "legenda": "Ilustração da questão 16 — recorte do caderno oficial Tipo 1." },
            "opcoes": [
                  "27,00.",
                  "27,25.",
                  "27,50.",
                  "28,00.",
                  "28,15."
            ],
            "respostaCorreta": 1,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa B."
      },
      {
            "id": "fgv2024-q17",
            "materia": "Informática Básica",
            "enunciado": "Questão 17 — Com o crescimento da internet ao longo dos anos, a quantidade de endereços IP disponíveis no protocolo IPv4 tornou-se insuficiente. Para solucionar esse problema e incorporar outras melhorias tecnológicas, o protocolo IPv6 foi desenvolvido como sucessor do IPv4. No contexto dos protocolos de internet IPv4 e IPv6, assinale a afirmativa correta.",
            "opcoes": [
                  "O IPv4 utiliza endereços de 64 bits, enquanto o IPv6 utiliza endereços de 128 bits.",
                  "O IPv6 elimina completamente a necessidade de NAT (Network Address Translation).",
                  "O IPv4 oferece maior eficiência no roteamento, pois possui cabeçalhos menores que o IPv6.",
                  "O IPv6 inclui o suporte nativo a funcionalidades como segurança e mobilidade, que são apenas opcionais no IPv4.",
                  "O IPv6 permite até quatro vezes mais endereços únicos do que o IPv4."
            ],
            "respostaCorreta": 3,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa D."
      },
      {
            "id": "fgv2024-q18",
            "materia": "Informática Básica",
            "enunciado": "Questão 18 — No início da Internet, as redes eram predominantemente cabeadas. Com a crescente demanda por mobilidade, as redes sem fio (Wi-Fi) surgiram e se tornaram amplamente utilizadas, tanto nos ambientes corporativos quanto nos ambientes domésticos. Considere os aspectos técnicos e operacionais de redes com fio (Ethernet) e redes sem fio. Assinale a opção que apresenta uma comparação tecnicamente correta e mais abrangente entre essas duas tecnologias.",
            "opcoes": [
                  "Redes sem fio alcançam taxas de latência menores que redes com fio devido à ausência de infraestrutura física de cabeamento.",
                  "Redes com fio oferecem maior estabilidade, largura de banda e segurança física, enquanto redes sem fio priorizam mobilidade e flexibilidade de implantação.",
                  "Redes sem fio são imunes a interferências de dispositivos externos devido à utilização de canais exclusivos para transmissão de dados.",
                  "Redes com fio utilizam cabeamento coaxial como padrão principal, enquanto redes sem fio operam exclusivamente na frequência de 2,4 GHz para evitar congestionamento.",
                  "Redes sem fio oferecem maior largura de banda e maior alcance em comparação às redes com fio devido ao uso de ondas de rádio para transmissão."
            ],
            "respostaCorreta": 1,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa B."
      },
      {
            "id": "fgv2024-q19",
            "materia": "Informática Básica",
            "enunciado": "Questão 19 — Processadores de texto são programas de computador projetados para criar, editar, formatar e imprimir documentos textuais. Eles são amplamente utilizados em diversos contextos, como no ambiente profissional, acadêmico e pessoal, devido à sua capacidade de produzir documentos bem estruturados de forma eficiente. Apesar de termos uma variedade de opções no mercado, os editores de texto mais famosos e mais utilizados são o Microsoft Word e LibreOffice Writer. O Microsoft Word e o LibreOffice Writer possuem funcionalidades semelhantes para facilitar a formatação de documentos. As opções a seguir apresentam funcionalidades comuns nativas entre os dois softwares, à exceção de uma. Assinale-a.",
            "opcoes": [
                  "Inserção de tabelas para a organização de dados.",
                  "Aplicação de estilos para formatar títulos e parágrafos.",
                  "Inserção de mala direta para o envio de documentos personalizados.",
                  "Colaboração em tempo real com múltiplos usuários diretamente no arquivo.",
                  "Exportação de documentos no formato PDF."
            ],
            "respostaCorreta": 3,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa D."
      },
      {
            "id": "fgv2024-q20",
            "materia": "Informática Básica",
            "enunciado": "Questão 20 — Planilhas eletrônicas são programas projetados para criar, organizar, calcular e analisar dados em formato tabular. Elas são amplamente utilizadas para tarefas que vão desde cálculos simples até análises complexas, sendo uma ferramenta essencial em áreas como finanças, gestão, estatística, ciência de dados e muitas outras. Existem várias opções no mercado, sendo os mais famosos e utilizados o Microsoft Excel e o LibreOffice Calc. No Microsoft Excel e no LibreOffice Calc, é possível realizar diversas operações para a manipulação e análise de dados. Assinale a funcionalidade que não é nativamente suportada por ambos os softwares.",
            "opcoes": [
                  "Criação de gráficos a partir de dados em planilhas.",
                  "Aplicação de filtros automáticos em tabelas.",
                  "Uso de tabelas dinâmicas para sumarização de dados.",
                  "Programação de macros em Python.",
                  "Importação de arquivos CSV para edição."
            ],
            "respostaCorreta": 3,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa D."
      },
      {
            "id": "fgv2024-q21",
            "materia": "Informática Básica",
            "enunciado": "Questão 21 — Um malware (abreviação de malicious software, ou “software malicioso”) é qualquer programa ou código projetado para prejudicar, explorar ou comprometer dispositivos, redes ou usuários. Ele pode roubar informações, causar danos ao sistema, espionar atividades ou obter controle de dispositivos sem a permissão do usuário. Entre os tipos principais de malware podemos citar worm, cavalo de Troia, spyware, adware, phishing, botnets, entre outros. Assinale a opção que descreve corretamente a principal diferença entre um worm e um cavalo de Troia.",
            "opcoes": [
                  "Worms dependem de um programa legítimo para se espalhar, enquanto cavalos de Troia são autônomos e se replicam automaticamente.",
                  "Worms podem se replicar automaticamente e se espalhar por redes, enquanto cavalos de Troia precisam ser instalados pelo usuário como se fossem programas legítimos.",
                  "Worms roubam informações sensíveis sem o conhecimento do usuário, enquanto cavalos de Troia criptografam dados para pedir resgate.",
                  "Worms não causam danos diretos, enquanto cavalos de Troia são exclusivamente destrutivos.",
                  "Worms exigem interação do usuário para ativação, enquanto cavalos de Troia se propagam sem necessidade de ação humana."
            ],
            "respostaCorreta": 1,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa B."
      },
      {
            "id": "fgv2024-q22",
            "materia": "Informática Básica",
            "enunciado": "Questão 22 — João, um profissional de TI, recebeu um e-mail com o título “Atualize sua senha agora para evitar bloqueio de conta”. O e-mail continha um link que levava a uma página idêntica ao site de sua instituição bancária, onde ele inseriu suas credenciais. Dias depois, João percebeu que sua conta havia sido acessada sem autorização, resultando em um prejuízo financeiro. Com base na situação descrita, assinale a opção que classifica corretamente o ataque cibernético sofrido por João.",
            "opcoes": [
                  "Ransomware, pois houve uma tentativa de bloqueio do acesso à conta de João, o que caracteriza o ataque.",
                  "Phishing, pois o atacante usou um e-mail fraudulento para capturar as credenciais de João.",
                  "DoS (Denial of Service), já que a conta de João foi acessada sem autorização, prejudicando o serviço.",
                  "Spoofing, porque João foi induzido a revelar informações sensíveis.",
                  "Malware, porque o e-mail provavelmente continha um programa malicioso que invadiu o sistema de João."
            ],
            "respostaCorreta": 1,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa B."
      },
      {
            "id": "fgv2024-q23",
            "materia": "Informática Básica",
            "enunciado": "Questão 23 — Considere o uso de criptografia assimétrica em uma transação online. Maria deseja enviar uma mensagem confidencial para João, garantindo que apenas ele possa ler o conteúdo. Para que essa segurança seja alcançada, Maria deve criptografar a mensagem",
            "opcoes": [
                  "usando a chave privada dela, garantindo que apenas João consiga descriptografar.",
                  "usando a chave pública de João, garantindo que somente João possa descriptografar com sua chave privada.",
                  "usando a chave pública dela, para que João possa descriptografar com sua chave privada.",
                  "com a chave privada de João, pois apenas João poderá descriptografá-la com sua chave pública.",
                  "com uma chave simétrica gerada por João, garantindo que ambos tenham acesso à mesma chave."
            ],
            "respostaCorreta": 1,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa B."
      },
      {
            "id": "fgv2024-q24",
            "materia": "Informática Básica",
            "enunciado": "Questão 24 — As licenças BSD, GPLv2 e GPLv3 possuem diferenças importantes quanto às permissões e restrições no uso, na modificação e na redistribuição de software. Assinale a opção que descreve corretamente uma característica distintiva entre essas licenças.",
            "opcoes": [
                  "A licença BSD exige que qualquer redistribuição de código modificado seja feita sob a mesma licença, assim como as licenças GPLv2 e GPLv3.",
                  "A GPLv3 introduz cláusulas adicionais para proteção contra práticas como a implementação de DRM (Digital Rights Management), o que não é abordado pela GPLv2.",
                  "As licenças BSD e GPLv2 possuem a mesma abordagem em relação à obrigatoriedade de compartilhar modificações do código.",
                  "A GPLv3 permite que o software licenciado sob a GPLv2 seja automaticamente compatível com a nova versão, independentemente do termo, ou qualquer versão posterior.",
                  "A licença BSD impede explicitamente o uso do software em projetos proprietários, o que a diferencia das licenças GPLv2 e GPLv3."
            ],
            "respostaCorreta": 1,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa B."
      },
      {
            "id": "fgv2024-q25",
            "materia": "Lei Orgânica da PCMG",
            "enunciado": "Questão 25 — João e Matheus, investigadores de polícia e integrantes de um mesmo Departamento da Polícia Civil do Estado de Minas Gerais (PCMG), estão interessados em realizar remoção por permuta. Nesse cenário, considerando as disposições da Lei Complementar Estadual nº 129/2013, a remoção de investigadores de polícia por permuta, nos limites de determinado Departamento de Polícia Civil, ingressa na competência da",
            "opcoes": [
                  "Superintendência de Informações e Inteligência Policial.",
                  "Superintendência de Planejamento, Gestão e Finanças.",
                  "Superintendência de Investigação e Polícia Judiciária.",
                  "Corregedoria-Geral de Polícia Civil.",
                  "Chefia Adjunta da PCMG."
            ],
            "respostaCorreta": 2,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa C."
      },
      {
            "id": "fgv2024-q26",
            "materia": "Lei Orgânica da PCMG",
            "enunciado": "Questão 26 — O Corregedor-Geral de Polícia Civil ministrou palestra aos novos policiais civis da PCMG, abordando, entre outros tópicos, a temática disciplinar, dando enfoque às penalidades previstas em lei. De acordo com a narrativa, avalie as afirmativas a seguir. I. Ausência do serviço, sem causa justificável, por mais de 30 dias, interpoladamente, durante um ano. II. Exercício de qualquer atividade remunerada, estando o servidor licenciado para tratamento de saúde. III. Procedimento irregular de natureza grave. Considerando as disposições da Lei Estadual nº 5.406/1969, será aplicada a pena de demissão na hipótese(s) elencada(s) em",
            "opcoes": [
                  "I, apenas.",
                  "II, apenas.",
                  "III, apenas.",
                  "II e III, apenas.",
                  "I, II e III."
            ],
            "respostaCorreta": 3,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa D."
      },
      {
            "id": "fgv2024-q27",
            "materia": "Lei Orgânica da PCMG",
            "enunciado": "Questão 27 — Lucas, policial civil do Estado de Minas Gerais, responde, na esfera administrativa, por ter praticado, em tese, transgressão disciplinar. Após a observância do contraditório e da ampla defesa, constatou-se que existia, no caso apresentado, uma causa justificante, influindo no julgamento em andamento. Nesse cenário, considerando as disposições da Lei Estadual nº 5.406/1969, assinale a opção que apresenta uma causa justificante.",
            "opcoes": [
                  "Ter o transgressor confessado, espontaneamente, a falta perante a autoridade sindicante.",
                  "Apresentar motivo de força maior plenamente comprovado e justificado.",
                  "Ter sido cometida a transgressão para evitar mal maior.",
                  "Ter bom comportamento anterior.",
                  "Ter prestado serviços relevantes."
            ],
            "respostaCorreta": 1,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa B."
      },
      {
            "id": "fgv2024-q28",
            "materia": "Lei Orgânica da PCMG",
            "enunciado": "Questão 28 — Aos integrantes das carreiras da PCMG, de acordo com a Lei Complementar Estadual nº 129/2013, serão atribuídas verbas indenizatórias e de gratificação, observados os respectivos critérios e requisitos. Nesse caso, considerando as disposições da Lei Complementar Estadual nº 129/2013, avalie se serão atribuídas aos policiais civis do Estado de Minas Gerais as seguintes verbas: I. Auxílio-natalidade, devido pelo nascimento de filho ou adoção, no valor da remuneração percebida pelo servidor na ocasião do nascimento ou da adoção, a ser paga à vista de certidão, admitida uma única percepção no caso de pai e mãe serem dos quadros da PCMG. II. Ajuda de custo, em caso de remoção de ofício ou a pedido ou designação para serviço ou estudo que importe em alteração do domicílio, no valor de um mês de vencimento do servidor. III. Translado ou remoção quando ferido, acidentado ou falecido em serviço. Está correto o que se apresenta em",
            "opcoes": [
                  "I, apenas.",
                  "II, apenas.",
                  "III, apenas.",
                  "I e III, apenas.",
                  "I, II e III."
            ],
            "respostaCorreta": 3,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa D."
      },
      {
            "id": "fgv2024-q29",
            "materia": "Lei Orgânica da PCMG",
            "enunciado": "Questão 29 — Carlos, policial civil do Estado de Minas Gerais, pretende afastar- se de suas funções, sem prejuízo da remuneração, com o objetivo de frequentar determinado curso. Para tanto, o referido agente público buscou informações na legislação que trata da matéria. De acordo com a narrativa, avalie as afirmativas a seguir. I. O Chefe da PCMG poderá conceder afastamento ao policial civil, sem prejuízo da remuneração, para frequentar cursos relacionados com o exercício das funções do cargo ocupado pelo policial civil, pelo prazo de seis meses, prorrogável até o máximo de seis meses. II. O policial civil que tenha se afastado das funções para estudo, especialização ou aperfeiçoamento, sem prejuízo da remuneração ou com ônus para a PCMG, ficará obrigado a prestar serviços pelo menos por mais cinco anos após o período do afastamento ou a ressarcir o Estado da importância despendida, inclusive com o custeio da viagem, em conformidade com o disposto em regulamento. III. O policial civil afastado não pode exercer nenhuma de suas funções, ou outra, pública ou particular, diversa da que motivou o ato, sob pena de cassação do ato de afastamento e do imediato retorno às atividades. Nesse cenário, considerando as disposições da Lei Complementar Estadual nº 129/2013, está correto o que se afirma em",
            "opcoes": [
                  "I, apenas.",
                  "II, apenas.",
                  "III, apenas.",
                  "II e III, apenas.",
                  "I, II e III."
            ],
            "respostaCorreta": 2,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa C."
      },
      {
            "id": "fgv2024-q30",
            "materia": "Lei Orgânica da PCMG",
            "enunciado": "Questão 30 — Matheus tomou conhecimento, por determinação do seu superior hierárquico, de que integrará comissão responsável pelo processamento de um pedido de revisão de pena aplicada no bojo de determinado processo administrativo disciplinar, sob o fundamento de que a decisão tomada foi contrária ao texto expresso na lei. Dessa forma, o referido agente público resolveu analisar a legislação de regência, com o objetivo de se atualizar sobre o instituto da revisão de processo administrativo. Nesse cenário, considerando as disposições da Lei Estadual nº 5.406/1969 (Lei Orgânica da Polícia Civil do Estado de Minas Gerais), assinale a afirmativa incorreta.",
            "opcoes": [
                  "A revisão poderá ser pedida pelo próprio punido ou por procurador legalmente habilitado, vedada, em caso de morte, a postulação por cônjuge sobrevivente.",
                  "Aquele que houver integrado a comissão de processo administrativo será impedido de atuar na revisão.",
                  "A Administração, julgada procedente a revisão, determinará a redução ou o cancelamento da pena.",
                  "A revisão, que poderá verificar-se a qualquer tempo, não autoriza a agravação da pena.",
                  "A simples alegação de injustiça da penalidade não constitui fundamento para revisão."
            ],
            "respostaCorreta": 0,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa A."
      },
      {
            "id": "fgv2024-q31",
            "materia": "Noções de Direito Administrativo",
            "enunciado": "Questão 31 — Antes de ser nomeado e empossado na qualidade de inspetor de polícia, Lucas, com o objetivo de melhor entender as funções que futuramente desempenhará, resolveu analisar como a Polícia Civil do Estado de Minas Gerais está inserida no contexto da Administração Pública. Considerando os entendimentos doutrinário e jurisprudencial dominantes, é correto afirmar que a Polícia Civil do Estado de Minas Gerais é",
            "opcoes": [
                  "um órgão público, integrante da Administração Pública Direta, fruto da desconcentração administrativa.",
                  "um órgão público, integrante da Administração Pública Direta, fruto da descentralização administrativa.",
                  "um órgão público, integrante da Administração Pública Indireta, fruto da desconcentração administrativa.",
                  "uma autarquia, integrante da Administração Pública Indireta, fruto da desconcentração administrativa.",
                  "uma autarquia, integrante da Administração Pública Indireta, fruto da descentralização administrativa."
            ],
            "respostaCorreta": 0,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa A."
      },
      {
            "id": "fgv2024-q32",
            "materia": "Noções de Direito Administrativo",
            "enunciado": "Questão 32 — Durante o cumprimento de uma diligência externa, determinada pela autoridade policial, Carlos, policial civil do Estado de Minas Gerais, agindo de forma negligente, acabou por atropelar um transeunte. Registre-se que, realizada perícia no local dos fatos, constatou-se que o pedestre não teve qualquer culpa para o advento do resultado danoso. Considerando as disposições da Constituição Federal e os entendimentos doutrinário e jurisprudencial dominantes, avalie as afirmativas a seguir e assinale (V) para a verdadeira e (F) para a falsa. ( ) O Estado de Minas Gerais poderá ser responsabilizado, subsidiariamente, em razão da conduta praticada por Carlos, caso este não tenha capacidade para arcar com eventual indenização fixada em benefício do transeunte. ( ) A responsabilidade civil de Carlos, na qualidade de agente público, é objetiva, pressupondo-se a demonstração do elemento anímico. ( ) Para que a responsabilidade civil do Estado de Minas Gerais possa ser invocada, é necessário que se demonstre, em juízo, no que consistiu a conduta negligente de Carlos. As afirmativas são, respectivamente,",
            "opcoes": [
                  "V – F – V.",
                  "F – F – F.",
                  "V – V – F.",
                  "F – V – F.",
                  "V – V – V."
            ],
            "respostaCorreta": 1,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa B."
      },
      {
            "id": "fgv2024-q33",
            "materia": "Noções de Direito Administrativo",
            "enunciado": "Questão 33 — Após ser aprovado em concorrido concurso público, José passará, em breve, a atuar na qualidade de inspetor de polícia da Polícia Civil do Estado de Minas Gerais. Nesse cenário, considerando os entendimentos doutrinário e jurisprudencial dominantes, é correto afirmar que José será um servidor público",
            "opcoes": [
                  "estatutário, espécie de agente público de fato, ocupante de um emprego público.",
                  "estatutário, espécie de agente público de direito, ocupante de um emprego público.",
                  "estatutário, espécie de agente público de direito, ocupante de um cargo público.",
                  "celetista, espécie de agente público de direito, ocupante de um cargo público.",
                  "celetista, espécie de agente público de fato, ocupante de um cargo público."
            ],
            "respostaCorreta": 2,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa C."
      },
      {
            "id": "fgv2024-q34",
            "materia": "Noções de Direito Administrativo",
            "enunciado": "Questão 34 — Após longa investigação, a Polícia Civil apurou que o agente público João, em março de 2024, agindo com dolo, teria percebido vantagem econômica direta para facilitar a contratação de serviços por preço superior ao valor de mercado, por parte do Estado de Minas Gerais. De acordo com a narrativa e considerando as disposições da Lei nº 8.429/1992, analise as afirmativas a seguir. I. João praticou ato de improbidade administrativa que importa enriquecimento ilícito. II. No curso da ação judicial, será assegurado a João o direito de ser interrogado sobre os fatos de que trata a demanda, e a sua recusa ou o seu silêncio não implicarão confissão. III. Em caso de condenação em primeira instância, a sentença de procedência estará sujeita ao instituto do reexame obrigatório. Está correto o que se afirma em",
            "opcoes": [
                  "I, apenas.",
                  "II, apenas.",
                  "III, apenas.",
                  "I e II, apenas.",
                  "I, II e III."
            ],
            "respostaCorreta": 3,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa D."
      },
      {
            "id": "fgv2024-q35",
            "materia": "Noções de Direito Administrativo",
            "enunciado": "Questão 35 — A autoridade competente, no âmbito da Polícia Civil de Minas Gerais, editou um decreto, com o objetivo de esmiuçar determinada legislação aprovada pela Assembleia Legislativa e sancionada pelo Governador do Estado, aplicável à referida instituição policial. Registre-se que, após alguns meses, descobriu-se que João, policial civil, havia descumprido, dolosamente, diversas determinações existentes no decreto. Com efeito, após a observância do contraditório e da ampla defesa, o agente público foi punido na esfera administrativa. Nesse cenário, considerando os entendimentos doutrinário e jurisprudencial dominantes, é correto afirmar que o decreto editado pela autoridade competente, no âmbito da Polícia Civil de Minas Gerais,",
            "opcoes": [
                  "é uma manifestação do poder regulamentar. Por sua vez, a punição suportada por João é fruto do poder disciplinar.",
                  "é uma manifestação do poder regulamentar. Por sua vez, a punição suportada por João é fruto do poder de polícia.",
                  "é uma manifestação do poder hierárquico. Por sua vez, a punição suportada por João é fruto do poder de polícia.",
                  "é uma manifestação do poder de polícia. Por sua vez, a punição suportada por João é fruto do poder disciplinar.",
                  "e a punição suportada por João são manifestações do poder de polícia."
            ],
            "respostaCorreta": 0,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa A."
      },
      {
            "id": "fgv2024-q36",
            "materia": "Noções de Direito Administrativo",
            "enunciado": "Questão 36 — Fábio, agente público, tomou conhecimento de que existe uma investigação em curso em seu detrimento, em razão da suposta prática de ato doloso de improbidade administrativa. O referido servidor, além de entrar em contato com um(a) advogado(a), passou a buscar informações junto à legislação de regência, em especial porque ele já teria sido punido pelo órgão de controle interno da sua instituição. De acordo com a narrativa e considerando as disposições da Lei nº 8.429/1992, analise as afirmativas a seguir. I. Na apuração dos ilícitos previstos na Lei de Improbidade Administrativa, será garantido ao investigado a oportunidade de manifestação por escrito e de juntada de documentos que comprovem suas alegações e auxiliem na elucidação dos fatos. II. As provas produzidas perante os órgãos de controle e as correspondentes decisões deverão ser consideradas na formação da convicção do Juiz, sem prejuízo da análise acerca do dolo na conduta do agente. III. As sanções eventualmente aplicadas em outras esferas deverão ser compensadas com as sanções aplicadas nos termos da Lei de Improbidade Administrativa. Está correto o que se afirma em",
            "opcoes": [
                  "I, apenas.",
                  "II, apenas.",
                  "III, apenas.",
                  "I e III, apenas.",
                  "I, II e III."
            ],
            "respostaCorreta": 4,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa E."
      },
      {
            "id": "fgv2024-q37",
            "materia": "Noções de Direito Constitucional",
            "enunciado": "Questão 37 — Após amplos estudos realizados pelo Ministério competente, foi sugerido ao Presidente da República a apresentação de projeto de lei estabelecendo uma política pública especificamente direcionada a duas regiões do país, fundada em níveis de desenvolvimento humano, o que redundaria em direcionamento diferenciado de recursos e tratamento mais favorecido, quando cotejado com aquele dispensado às demais regiões. O presidente do partido político Alfa, que tem grande penetração nas regiões preteridas, solicitou que sua assessoria analisasse a sua compatibilidade com os objetivos fundamentais da República Federativa do Brasil. A assessoria esclareceu corretamente que a proposta",
            "opcoes": [
                  "não possui conformidade constitucional por destoar do objetivo fundamental de garantir o desenvolvimento nacional.",
                  "deve ser veiculada por meio de emenda constitucional, de modo a excepcionar a exigência de tratamento igualitário entre os entes federativos.",
                  "afronta a concepção de igualdade formal que deve reger o Estado de Direito, legitimando distinções de caráter arbitrário que buscarão amparo no subjetivismo do gestor.",
                  "é expressamente vedada pela ordem constitucional, que exige uniformidade das políticas públicas promovidas por cada ente federativo no interior do seu território.",
                  "se ajusta ao objetivo fundamental de reduzir as desigualdades sociais e regionais, ainda que redunde em tratamento inicial distinto entre as regiões do país."
            ],
            "respostaCorreta": 4,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa E."
      },
      {
            "id": "fgv2024-q38",
            "materia": "Noções de Direito Constitucional",
            "enunciado": "Questão 38 — De acordo com a Lei Federal nº X, a generalidade das pessoas maiores e capazes, que se encontrem no pleno gozo dos seus direitos políticos, deveria participar de determinada atividade de interesse coletivo desenvolvida pelas estruturas estatais de poder. A participação ocorreria mediante convocação e em caráter gratuito. Jonas foi convocado com base nesse diploma normativo, mas se sentiu extremamente desconfortável em atuar, pois a atividade a ser desenvolvida era francamente contrária à sua convicção política. Na situação descrita, consoante a ordem constitucional, é correto afirmar que Jonas",
            "opcoes": [
                  "praticará crime inafiançável, se não cumprir a obrigação legal a todos imposta.",
                  "não pode eximir-se, em nenhuma hipótese, de cumprir obrigação legal a todos imposta.",
                  "estará em harmonia com a juridicidade caso cumpra prestação alternativa fixada em lei.",
                  "somente pode deixar de cumprir a obrigação legal, por motivo de crença religiosa, se a lei for inconstitucional.",
                  "somente pode eximir-se de cumprir obrigação legal a todos imposta por motivo de crença religiosa, o que não é o caso."
            ],
            "respostaCorreta": 2,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa C."
      },
      {
            "id": "fgv2024-q39",
            "materia": "Noções de Direito Constitucional",
            "enunciado": "Questão 39 — João, cientista político, ao analisar as características do Estado de Direito Alfa, constatou que se trata de unidade existencial que apregoa uma concepção de máximo desenvolvimento material, ainda que redunde em sacrifício da liberdade individual. Ao analisar a referida característica à luz da finalidade do Estado, João concluiu corretamente que se está perante fins",
            "opcoes": [
                  "limitados.",
                  "subjetivos.",
                  "descritivos.",
                  "expansivos.",
                  "dogmáticos."
            ],
            "respostaCorreta": 3,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa D."
      },
      {
            "id": "fgv2024-q40",
            "materia": "Noções de Direito Constitucional",
            "enunciado": "Questão 40 — Foi identificada uma grave crise política no Município Beta, localizado no território do Estado Sigma e no qual está situado um importante porto nacional, de grande relevância estratégica para a exportação de determinado gênero alimentício. Por essa razão, diversas estruturas orgânicas federais se reuniram com o objetivo de apresentar ao Presidente da República proposta de decretação de intervenção federal no referido município. Com isso, almejavam evitar possíveis impactos na balança comercial brasileira. Ao fim da reunião, concluiu-se corretamente que",
            "opcoes": [
                  "a decretação da intervenção pressupõe prévia autorização do Supremo Tribunal Federal.",
                  "em razão do nível federativo no qual os fatos ocorreram, a União não pode decretar a intervenção.",
                  "a intervenção pode ser decretada, considerando que a narrativa não descreve típico interesse local.",
                  "a decretação da intervenção pressupõe requerimento nesse sentido do Chefe do Poder Executivo de Beta.",
                  "a intervenção pode ser decretada pelo Presidente da República independentemente da provocação de outro órgão."
            ],
            "respostaCorreta": 1,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa B."
      },
      {
            "id": "fgv2024-q41",
            "materia": "Noções de Direito Constitucional",
            "enunciado": "Questão 41 — O Secretário de Administração Penitenciária do Estado Alfa, autoridade máxima do sistema penitenciário e do seu órgão administrador, foi comunicado do início de uma rebelião na unidade prisional Kappa, no qual se encontravam os presos provisórios da região norte do Estado. Em razão desses acontecimentos, a assessoria do Secretário constatou a necessidade de ser reforçada a segurança no local, o que lhe foi devidamente comunicado. À luz da sistemática constitucional, é correto afirmar que o Secretário",
            "opcoes": [
                  "pode determinar que a polícia penal ou a polícia militar realize a segurança do local.",
                  "pode determinar que a polícia penal, vinculada que é à Secretaria, realize a segurança do local.",
                  "deve requerer ao Governador do Estado que determine à polícia penal a realização da segurança do local.",
                  "deve requerer ao Comandante Geral da Polícia Militar que determine o comparecimento de efetivo ao local.",
                  "deve requerer ao Governador do Estado que determine a realização da segurança do local, o que pode ser feito pela polícia penal ou pela polícia militar."
            ],
            "respostaCorreta": 1,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa B."
      },
      {
            "id": "fgv2024-q42",
            "materia": "Noções de Direito Constitucional",
            "enunciado": "Questão 42 — A Lei Federal nº X, com o objetivo de exasperar o combate ao crime organizado, dispôs que o silêncio dos investigados que se encontrem presos provisoriamente pela prática da infração penal de organização criminosa, bem como pela prática de crimes conexos, seria interpretado em seu desfavor. Esse diploma normativo, comemorado por alguns setores do ambiente sociopolítico, foi duramente criticado por outros. Considerando os balizamentos estabelecidos pela ordem constitucional, é correto afirmar que",
            "opcoes": [
                  "esse diploma normativo afronta o direito fundamental ao silêncio, de modo que a prova produzida com base na Lei Federal nº X é ilícita.",
                  "a prova a ser obtida é lícita, na medida em que foi produzida em harmonia com a lei, logo, pode ser considerada pela autoridade competente.",
                  "ainda que se trate de prova ilícita, pode ser considerada pela autoridade competente na medida em que se mostre relevante para a conclusão da investigação.",
                  "a sistemática de combate às organizações criminosas não pode ser objeto de disciplina diferenciada, sob pena de afronta à isonomia, logo, a Lei Federal nº X é inconstitucional.",
                  "o silêncio, enquanto projeção da personalidade individual, não é matéria afeta a padrões normativos, mas mera circunstância fática, que pode ser avaliada conforme a lei, logo, a Lei Federal nº X é constitucional."
            ],
            "respostaCorreta": 0,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa A."
      },
      {
            "id": "fgv2024-q43",
            "materia": "Noções de Direito Penal",
            "enunciado": "Questão 43 — Daniel, ao ter conhecimento de que um colega de trabalho foi vítima de determinado crime contra o patrimônio, ensejando elevado prejuízo financeiro, dirigiu-se a ele e, agindo com dolo, solicitou, para si, a quantia de três salários mínimos, a pretexto de influir em ato praticado por policiais civis da Delegacia de Polícia da cidade, com o objetivo de agilizar as investigações. Disse, por fim, que os referidos agentes públicos eram seus amigos há anos e que atenderiam ao seu pleito. Nesse cenário, considerando as disposições do Código Penal, é correto afirmar que Daniel responderá pelo crime de",
            "opcoes": [
                  "advocacia administrativa.",
                  "exploração de prestígio.",
                  "tráfico de influência.",
                  "corrupção passiva.",
                  "corrupção ativa."
            ],
            "respostaCorreta": 2,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa C."
      },
      {
            "id": "fgv2024-q44",
            "materia": "Noções de Direito Penal",
            "enunciado": "Questão 44 — Após o encerramento da jornada de trabalho diária, Maria, maior e capaz, residente e domiciliada em Vespasiano/MG, ingressou em um coletivo com destino à sua casa, sentando-se ao lado de Luís, que ela desconhecia. Durante o trajeto do ônibus, Maria percebeu que o agente estava tocando suas próprias partes íntimas, enquanto olhava, incessantemente, para ela. Diante do intenso incômodo, a vítima pediu para que Luís interrompesse o comportamento em curso, mas ele deu continuidade à conduta, praticando ato libidinoso com o objetivo de satisfazer a própria lascívia. Nesse cenário, considerando as disposições do Código Penal, é correto afirmar que Luís responderá pelo crime de",
            "opcoes": [
                  "importunação sexual, com a incidência de uma causa de aumento de pena, já que a conduta ocorreu no interior de um transporte coletivo de passageiros.",
                  "assédio sexual, com a incidência de uma causa de aumento de pena, já que a conduta ocorreu no interior de um transporte coletivo de passageiros.",
                  "violação sexual mediante fraude, sem causas de aumento de pena.",
                  "importunação sexual, sem causas de aumento de pena.",
                  "assédio sexual, sem causas de aumento de pena."
            ],
            "respostaCorreta": 3,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa D."
      },
      {
            "id": "fgv2024-q45",
            "materia": "Noções de Direito Penal",
            "enunciado": "Questão 45 — Em janeiro de 2025, no Município de Viçosa/MG, Jonas se aproximou de um transeunte e, mediante grave ameaça, consubstanciada no emprego de uma faca, determinou a entrega do seu telefone celular, sendo atendido. Em seguida, Jonas, na posse da res furtiva, correu, mas acabou sendo capturado em flagrante por um policial civil à paisana, três quarteirões depois. Sendo assim, a vítima logrou recuperar o bem móvel que havia sido levado. Nesse cenário, considerando as disposições do Código Penal, é correto afirmar que Jonas responderá pelo crime de",
            "opcoes": [
                  "extorsão tentada, sem a incidência de causas de aumento de pena, pois o emprego de arma branca deixou de ser majorante no referido delito.",
                  "roubo tentado, sem a incidência de causas de aumento de pena, pois o emprego de arma branca deixou de ser majorante no referido delito.",
                  "extorsão consumada, com a incidência da causa de aumento de pena atrelada ao emprego de arma branca.",
                  "roubo tentado, com a incidência da causa de aumento de pena atrelada ao emprego de arma branca.",
                  "roubo consumado, com a incidência da causa de aumento de pena atrelada ao emprego de arma branca."
            ],
            "respostaCorreta": 4,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa E."
      },
      {
            "id": "fgv2024-q46",
            "materia": "Noções de Direito Penal",
            "enunciado": "Questão 46 — Lucas, investigador de polícia, cumprindo ordens da autoridade policial, compareceu ao imóvel de Matheus, localizado na cidade de Divinópolis/MG, com o objetivo de intimá-lo para ser ouvido em um inquérito policial em curso. Nesse contexto, ao tomar ciência dos fatos, Matheus, irritado e agindo com dolo de lesionar, desferiu dois socos no rosto de Lucas. Em razão da conduta praticada, o policial permaneceu afastado de suas funções por uma semana. Nesse cenário, considerando as disposições do Código Penal, é correto afirmar que Matheus responderá pelo crime de lesão corporal",
            "opcoes": [
                  "simples, sendo certo que a pena será aumentada de um a dois terços, já que a conduta foi praticada contra policial civil, no exercício da função.",
                  "culposa, sendo certo que o fato de a vítima ser policial civil, no exercício da função, não dá azo ao aumento da pena.",
                  "simples, sendo certo que o fato de a vítima ser policial civil, no exercício da função, não dá azo ao aumento da pena.",
                  "gravíssima, já que a conduta foi praticada contra policial civil, no exercício da função.",
                  "grave, já que a conduta foi praticada contra policial civil, no exercício da função."
            ],
            "respostaCorreta": 0,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa A."
      },
      {
            "id": "fgv2024-q47",
            "materia": "Noções de Direito Penal",
            "enunciado": "Questão 47 — João, servidor público do Município de Belo Horizonte/MG, agindo com dolo, compareceu a uma delegacia de polícia, afirmando que Lucas, colega de repartição pública, estaria desviando bens públicos em proveito próprio. Registre-se que João tinha conhecimento da inocência de Lucas, mas agiu para prejudicá-lo. Instaurado um inquérito policial para apurar os fatos, constatou- se que as alegações eram falsas. Nesse cenário, considerando as disposições do Código Penal, é correto afirmar que João responderá pelo crime de",
            "opcoes": [
                  "comunicação falsa de crime, na modalidade qualificada, por envolver alegação de prática de crime contra a Administração Pública.",
                  "denunciação caluniosa, na modalidade qualificada, por envolver alegação de prática de crime contra a Administração Pública.",
                  "falso testemunho, na modalidade qualificada, por envolver alegação de prática de crime contra a Administração Pública.",
                  "comunicação falsa de crime, na modalidade simples.",
                  "denunciação caluniosa, na modalidade simples."
            ],
            "respostaCorreta": 4,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa E."
      },
      {
            "id": "fgv2024-q48",
            "materia": "Noções de Direito Processual Penal",
            "enunciado": "Questão 48 — Encerrado o curso de formação na Academia de Polícia, João foi designado para atuar, na qualidade de plantonista, no norte do Estado de Minas Gerais. Nesse contexto, logo no início do primeiro plantão do referido agente público, a Polícia Militar encaminhou Caio, capturado em flagrante, à Delegacia de Polícia. De acordo com a narrativa, avalie as afirmativas a seguir. I. Apresentado o preso à autoridade competente, esta ouvirá o condutor e colherá, desde logo, sua assinatura, entregando- lhe a cópia do termo e o recibo de entrega do preso. Em seguida, procederá à oitiva das testemunhas que o acompanharem e ao interrogatório do acusado sobre a imputação que lhe é feita, colhendo, após cada oitiva, suas respectivas assinaturas, lavrando, a autoridade, afinal, o auto. II. A prisão de qualquer pessoa e o local onde se encontra serão comunicados, em até 24 horas, ao Ministério Público e à família do preso ou à pessoa por ele indicada. III. Em até 48 horas após a realização da prisão, será encaminhado ao Juiz competente o auto de prisão em flagrante e, caso o autuado não informe o nome de seu(sua) advogado(a), a cópia integral para a Defensoria Pública. Considerando as disposições do Código de Processo Penal, está correto o que se afirma em",
            "opcoes": [
                  "I, apenas.",
                  "II, apenas.",
                  "III, apenas.",
                  "I e III, apenas.",
                  "I, II e III."
            ],
            "respostaCorreta": 0,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa A."
      },
      {
            "id": "fgv2024-q49",
            "materia": "Noções de Direito Processual Penal",
            "enunciado": "Questão 49 — João, agindo com dolo, efetuou disparos de arma de fogo em Bruno, seu desafeto, o qual, imediatamente, faleceu, ensejando forte repercussão social na municipalidade. Assim que tiver conhecimento da infração penal, a autoridade policial pode, com base no Código de Processo Penal, assumir os procedimentos a seguir, à exceção de um. Assinale-o.",
            "opcoes": [
                  "Deverá colher informações sobre a existência de filhos, respectivas idades, se possuem alguma deficiência e o nome e o contato de eventual responsável pelos cuidados dos filhos, indicados pela pessoa presa.",
                  "Deverá dirigir-se ao local, providenciando para que não se alterem o estado e a conservação das coisas, até a chegada dos peritos criminais.",
                  "Deverá apreender os objetos que tiverem relação com o fato, após liberados pelos investigadores de polícia.",
                  "Deverá determinar, se for o caso, que se proceda a exame de corpo de delito e a quaisquer outras perícias.",
                  "Deverá colher todas as provas que servirem para o esclarecimento do fato e suas circunstâncias."
            ],
            "respostaCorreta": 2,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa C."
      },
      {
            "id": "fgv2024-q50",
            "materia": "Noções de Direito Processual Penal",
            "enunciado": "Questão 50 — Jonas, recém-empossado no cargo de investigador de polícia, durante o curso de formação realizado na Academia de Polícia, participou de diversas palestras que tinham o inquérito policial como tema. Nesse cenário, considerando as disposições do Código de Processo Penal, avalie as afirmativas a seguir e assinale (V) para a verdadeira e (F) para a falsa. ( ) Depois de ordenado o arquivamento do inquérito pela autoridade judiciária, por falta de base para a denúncia, a autoridade policial não poderá proceder a novas pesquisas, inclusive se tiver notícia de outras provas. ( ) O Ministério Público não poderá requerer a devolução do inquérito à autoridade policial, senão para novas diligências, imprescindíveis ao oferecimento da denúncia. ( ) A autoridade policial não poderá mandar arquivar os autos de inquérito. As afirmativas são, respectivamente,",
            "opcoes": [
                  "V – F – V.",
                  "F – V – F.",
                  "V – V – F.",
                  "V – V – V.",
                  "F – V – V."
            ],
            "respostaCorreta": 4,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa E."
      },
      {
            "id": "fgv2024-q51",
            "materia": "Noções de Direito Processual Penal",
            "enunciado": "Questão 51 — O direito de representação no contexto da ação penal, de acordo com o Código de Processo Penal, poderá ser exercido, pessoalmente ou por procurador, com poderes especiais. Em relação ao tema, avalie as afirmativas a seguir. I. Se com a representação forem oferecidos elementos que habilitem o Ministério Público a promover a ação penal, o órgão ministerial solicitará que o inquérito policial seja concluído no prazo de 15 dias, findo o qual oferecerá denúncia. II. Oferecida ou reduzida a termo a representação, a autoridade policial procederá a inquérito, ou, não sendo competente, remetê-lo-á à autoridade que o for. III. A representação conterá todas as informações que possam servir à apuração do fato e da autoria. Considerando as disposições do Código de Processo Penal, está correto o que se afirma em",
            "opcoes": [
                  "I, apenas.",
                  "I e II, apenas.",
                  "I e III, apenas.",
                  "II e III, apenas.",
                  "I, II e III."
            ],
            "respostaCorreta": 3,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa D."
      },
      {
            "id": "fgv2024-q52",
            "materia": "Noções de Direito Processual Penal",
            "enunciado": "Questão 52 — Acerca da teoria geral da prova, segundo o Código de Processo Penal, avalie as afirmativas a seguir. I. O Juiz formará sua convicção pela livre apreciação da prova produzida em contraditório judicial, não podendo fundamentar sua decisão exclusivamente nos elementos informativos colhidos na investigação, ressalvadas as provas cautelares, não repetíveis e antecipadas. II. São inadmissíveis, devendo ser desentranhadas do processo, as provas ilícitas, assim entendidas aquelas obtidas em violação a normas constitucionais ou legais. III. Preclusa a decisão de desentranhamento da prova declarada inadmissível, esta será inutilizada por decisão judicial, facultado às partes acompanhar o incidente. Está correto o que se afirma em",
            "opcoes": [
                  "I, apenas.",
                  "I e II, apenas.",
                  "I e III, apenas.",
                  "II e III, apenas.",
                  "I, II e III."
            ],
            "respostaCorreta": 4,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa E."
      },
      {
            "id": "fgv2024-q53",
            "materia": "Legislação Penal e Processual Extravagante",
            "enunciado": "Questão 53 — Após ser agredida, física e verbalmente, por seu companheiro, Maria, rompendo com o ciclo de violência existente, resolve se encaminhar à Delegacia de Polícia, onde pretende narrar o ocorrido. Considerando as disposições da Lei nº 11.340/2006, avalie se a inquirição de Maria deve seguir as diretrizes abaixo: I. A garantia de que, em nenhuma hipótese, ela terá contato direto com investigados ou suspeitos ou com pessoas a eles relacionadas. II. A não revitimização da depoente, evitando sucessivas inquirições sobre o mesmo fato nos âmbitos criminal, cível e administrativo, bem como questionamentos sobre a vida privada. III. A salvaguarda da integridade física, psíquica e emocional da depoente, considerada a sua condição peculiar de pessoa em situação de violência doméstica e familiar. Está correto o que se afirma em",
            "opcoes": [
                  "I, apenas.",
                  "I e II, apenas.",
                  "I e III, apenas.",
                  "II e III, apenas.",
                  "I, II e III."
            ],
            "respostaCorreta": 4,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa E."
      },
      {
            "id": "fgv2024-q54",
            "materia": "Legislação Penal e Processual Extravagante",
            "enunciado": "Questão 54 — Fábio, reincidente em crime doloso, cumpre pena definitiva, em regime fechado, pela prática do crime de roubo circunstanciado pelo emprego de arma de fogo. No curso da execução penal, sobrevém o falecimento do cônjuge do apenado. Nesse cenário, considerando as disposições da Lei de Execução Penal, é correto afirmar que Fábio",
            "opcoes": [
                  "tem direito à permissão de saída, que será concedida pelo diretor do estabelecimento onde se encontra preso.",
                  "tem direito à saída temporária, que será concedida pelo diretor do estabelecimento onde se encontra preso.",
                  "tem direito à saída temporária, mediante escolta, perdurando pelo tempo necessário à finalidade da saída.",
                  "não tem direito à permissão de saída, por estar cumprindo pena em regime fechado.",
                  "não tem direito à permissão de saída, por ser reincidente em crime doloso."
            ],
            "respostaCorreta": 0,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa A."
      },
      {
            "id": "fgv2024-q55",
            "materia": "Legislação Penal e Processual Extravagante",
            "enunciado": "Questão 55 — Após ser capturado em flagrante com 500 pinos de cocaína, em local dominado pelo tráfico de drogas, Mário foi encaminhado, por policiais militares, à Delegacia de Polícia de plantão. Sobre a hipótese narrada, considerando as disposições da Lei nº 11.343/2006, avalie as afirmativas a seguir e assinale (V) para a verdadeira e (F) para a falsa. ( ) Para efeito da lavratura do auto de prisão em flagrante e do estabelecimento da materialidade do delito, é suficiente o laudo de constatação da natureza e quantidade da droga, firmado por perito oficial ou, na falta deste, por duas pessoas idôneas. ( ) Recebida a cópia do auto de prisão em flagrante, o Juiz, no prazo de dez dias, certificará a regularidade formal do laudo de constatação e determinará a destruição das drogas apreendidas, guardando-se amostra necessária à realização do laudo definitivo. ( ) A destruição das drogas será executada pelo Delegado de Polícia competente no prazo de 30 dias na presença do Juiz, do Ministério Público e da autoridade sanitária. As afirmativas são, respectivamente,",
            "opcoes": [
                  "V – F – V.",
                  "V – V – V.",
                  "F – V – F.",
                  "F – F – F.",
                  "F – V – V."
            ],
            "respostaCorreta": 2,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa C."
      },
      {
            "id": "fgv2024-q56",
            "materia": "Legislação Penal e Processual Extravagante",
            "enunciado": "Questão 56 — De acordo com a Lei nº 12.850/2013, a infiltração de agentes de polícia em tarefas de investigação, representada pelo Delegado de Polícia ou requerida pelo Ministério Público, após manifestação técnica do Delegado de Polícia quando solicitada no curso de inquérito policial, será precedida de circunstanciada, motivada e sigilosa autorização judicial, que estabelecerá seus limites. De acordo com a narrativa e considerando as disposições da Lei nº 12.850/2013, avalie as afirmativas a seguir. I. No curso do inquérito policial, o Delegado de Polícia poderá determinar aos seus agentes, e o Ministério Público poderá requisitar, a qualquer tempo, relatório da atividade de infiltração. II. A infiltração será autorizada pelo prazo de seis meses, prorrogável uma única vez, por igual período, desde que comprovada sua necessidade. III. Na hipótese de representação do Delegado de Polícia, o Juiz competente, antes de decidir, ouvirá o Ministério Público. Está correto o que se afirme em",
            "opcoes": [
                  "I, apenas.",
                  "I e II, apenas.",
                  "I e III, apenas.",
                  "II e III, apenas.",
                  "I, II e III."
            ],
            "respostaCorreta": 2,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa C."
      },
      {
            "id": "fgv2024-q57",
            "materia": "Noções de Direitos Humanos",
            "enunciado": "Questão 57 — Assinale a opção que apresenta corretamente uma característica dos Direitos Humanos, aqueles direitos essenciais e indispensáveis à vida digna.",
            "opcoes": [
                  "Renunciabilidade, pois o titular do direito pode abdicar do seu exercício.",
                  "Alienabilidade, uma vez que podem ser objetos de ação indenizatória, quando violados.",
                  "Essencialidade, em razão de serem essenciais por natureza, do ponto de vista material e formal.",
                  "Prescritibilidade, posto que devem ser exercidos em um determinado período, sob pena de preclusão.",
                  "Dependência, uma vez que são direitos autônomos, que são exercidos de forma independente, um dos outros."
            ],
            "respostaCorreta": 2,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa C."
      },
      {
            "id": "fgv2024-q58",
            "materia": "Noções de Direitos Humanos",
            "enunciado": "Questão 58 — O Estado Brasileiro integra o Sistema Interamericano de Direitos Humanos. Nesse contexto, assinale a afirmativa correta.",
            "opcoes": [
                  "O Sistema interamericano de Direitos Humanos é composto pela Comissão Interamericana de Direitos Humanos e pela Corte Internacional de Justiça.",
                  "A Convenção Interamericana contra o Racismo, a Discriminação Racial e Formas Correlatas de Intolerância foi incorporada pelo Brasil com status de emenda constitucional.",
                  "A sentença do Caso Favela Nova Brasília para ser válida, precisa ser homologada pelo Superior Tribunal de Justiça, conforme o rito das sentenças estrangeiras.",
                  "A Declaração Americana de Direitos Humanos é o instrumento normativo fundamental da Organização dos Estados Americanos.",
                  "O sistema interamericano pode ser acionado por qualquer cidadão, que tenha um direito humano violado, que sempre terá seu caso diretamente julgado pela Corte DH."
            ],
            "respostaCorreta": 1,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa B."
      },
      {
            "id": "fgv2024-q59",
            "materia": "Noções de Direitos Humanos",
            "enunciado": "Questão 59 — O Estado Brasileiro faz parte do Sistema Global de Proteção dos Direitos Humanos, decorrente da Organização das Nações Unidas (ONU). Sobre este assunto, assinale a afirmativa correta.",
            "opcoes": [
                  "A Declaração Universal dos Direitos Humanos é norma jurídica de observância obrigatória por todos os Estados que a ratificaram.",
                  "O Pacto Internacional sobre direitos civis e políticos foi incorporado automaticamente no âmbito interno do Brasil, com a sua ratificação perante a ONU.",
                  "O Caso Alyne Pimentel é um caso de condenação do Brasil sobre morte materna proferida pelo Comitê pela Eliminação de Todas as Formas de Discriminação contra a Mulher.",
                  "Com a criação das Nações Unidas, os Estados integrantes do Sistema ONU se obrigaram a observar os Direitos Humanos previstos nos tratados aprovados por aquele colegiado.",
                  "A Convenção sobre os direitos da Criança é um exemplo de normativa que foi ratificada, sem ressalvas, por todos os Estados-membros da ONU."
            ],
            "respostaCorreta": null,
            "anulada": true,
            "explicacao": "Questão anulada no gabarito oficial definitivo da FGV (Tipo 1): ponto para todos, fora da correção neste simulado."
      },
      {
            "id": "fgv2024-q60",
            "materia": "Noções de Direitos Humanos",
            "enunciado": "Questão 60 — A Emenda Constitucional nº 45/2004 aprimorou as regras de internalização dos tratados internacionais sobre Direitos Humanos. Sobre essa temática, avalie as afirmativas a seguir e assinale (V) para a verdadeira e (F) para a falsa. ( ) Prevalece o entendimento do Supremo Tribunal Federal de que, após o advento da EC nº 45/2004, todos os tratados de Direitos Humanos têm natureza de norma constitucional. ( ) Os tratados e convenções internacionais sobre Direitos Humanos que forem aprovados, em cada Casa do Congresso Nacional, em dois turnos, por três quintos dos votos dos respectivos membros, serão equivalentes às emendas constitucionais. ( ) Os tratados e convenções de Direitos Humanos ratificados pelo Brasil não precisam ser aprovados pelo Congresso Nacional, tendo em vista o disposto no Art. 5º, § 1º, da Constituição Federal. As afirmativas são, respectivamente,",
            "opcoes": [
                  "F – V – F.",
                  "F – F – V.",
                  "F – F – F.",
                  "V – V – F.",
                  "V – F – V."
            ],
            "respostaCorreta": 0,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa A."
      },
      {
            "id": "fgv2024-q61",
            "materia": "Noções de Medicina Legal",
            "enunciado": "Questão 61 — Sobre perícia, como o conjunto de procedimentos técnicos que tem como finalidade o esclarecimento de um fato à Justiça, assinale a afirmativa correta.",
            "opcoes": [
                  "O laudo pericial sempre será um documento sigiloso.",
                  "A perícia não pode ser negada às partes pelo Juiz ou autoridade policial.",
                  "O Juiz não ficará adstrito ao laudo, podendo rejeitá-lo no todo ou em partes.",
                  "A perícia pode ser substituída pela confissão do acusado, mesmo quando a infração deixar vestígios.",
                  "A perícia é um ato de instrução exclusivo da fase de inquérito policial, não podendo ser realizada na fase processual penal."
            ],
            "respostaCorreta": 2,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa C."
      },
      {
            "id": "fgv2024-q62",
            "materia": "Noções de Medicina Legal",
            "enunciado": "Questão 62 — Relacione as etapas do rastreamento do vestígio que compõem a cadeia de custódia, listadas a seguir, às respectivas características. 1. Fixação 2. Isolamento 3. Reconhecimento 4. Descarte 5. Processamento ( ) Ato de distinguir um elemento como de potencial interesse para a produção da prova pericial. ( ) Descrição detalhada do vestígio, como foi encontrado na cena do crime. ( ) Ato pericial propriamente dito, manipulação do vestígio e confecção do laudo. ( ) Ato de evitar que se altere o estado das coisas, preservando o ambiente imediato, mediato e relacionado aos vestígios do local de crime. ( ) Liberação do vestígio mediante autorização judicial. Assinale a opção que apresenta a relação correta, segundo a ordem apresentada.",
            "opcoes": [
                  "1 – 3 – 4 – 5 – 2.",
                  "2 – 1 – 5 – 3 – 4.",
                  "2 – 5 – 1 – 4 – 3.",
                  "3 – 1 – 5 – 2 – 4.",
                  "3 – 2 – 1 – 5 – 4."
            ],
            "respostaCorreta": 3,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa D."
      },
      {
            "id": "fgv2024-q63",
            "materia": "Noções de Medicina Legal",
            "enunciado": "Questão 63 — Sobre a identificação humana, assinale a afirmativa incorreta.",
            "opcoes": [
                  "O exame de DNA é sempre a melhor opção para a identificação de remanescentes humanos.",
                  "O exame odontológico para identificação depende do confronto de informações ante mortem e post mortem.",
                  "Os ossos do crânio e da pelve permitem a estimativa do sexo do indivíduo por métodos não métricos ou morfológicos.",
                  "A primeira fase da identificação necropapiloscópica busca coincidências entre as figuras delta, arco, presilhas externa e interna e verticilo.",
                  "São necessários doze pontos coincidentes e nenhum excludente para a comprovação da identificação necropapiloscópica."
            ],
            "respostaCorreta": 0,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa A."
      },
      {
            "id": "fgv2024-q64",
            "materia": "Noções de Medicina Legal",
            "enunciado": "Questão 64 — Os elementos da balística terminal são importantes para estimar a distância entre a vítima e o atirador. Sobre o anel de Fisch, assinale a afirmativa correta.",
            "opcoes": [
                  "Só existe em disparos a curta distância.",
                  "Corresponde aos orifícios de saída de arma longa.",
                  "É formado por orla de equimose, escoriação e enxugo.",
                  "Está presente em orifícios de entrada com cano encostado.",
                  "É formado por zonas de tatuagem, queimadura e esfumaçamento."
            ],
            "respostaCorreta": 2,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa C."
      },
      {
            "id": "fgv2024-q65",
            "materia": "Noções de Medicina Legal",
            "enunciado": "Questão 65 — A tanatologia forense estuda, por meio da cronotanatognose, a sequência de fenômenos cadavéricos para determinação da hora da morte. Sobre esse período, assinale a afirmativa correta.",
            "opcoes": [
                  "O resfriamento é o primeiro sinal de morte.",
                  "A putrefação tem início após 48 horas de morte.",
                  "A rigidez cadavérica é o primeiro sinal de certeza de morte.",
                  "A rigidez cadavérica e a putrefação são sinais precoces de morte.",
                  "O período de incerteza corresponde às primeiras seis horas após a morte."
            ],
            "respostaCorreta": 4,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa E."
      },
      {
            "id": "fgv2024-q66",
            "materia": "Noções de Criminologia",
            "enunciado": "Questão 66 — O fenômeno criminológico que se refere à estatística de crimes cometidos por funcionários públicos contra vítimas que não denunciam o fato por temor de represálias é denominado:",
            "opcoes": [
                  "Cifra negra.",
                  "Cifra amarela.",
                  "Cifra dourada.",
                  "Cifra verde.",
                  "Cifra cinza."
            ],
            "respostaCorreta": 1,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa B."
      },
      {
            "id": "fgv2024-q67",
            "materia": "Noções de Criminologia",
            "enunciado": "Questão 67 — No que se refere às Escolas da Criminologia, assinale a afirmativa correta.",
            "opcoes": [
                  "A Escola Clássica da Criminologia tinha como principal expoente Cesare Lombroso.",
                  "A Escola da Criminologia Crítica tem como principal objeto de estudo o delinquente.",
                  "A Criminologia Radical rechaça a metodologia interdisciplinar.",
                  "A Teoria do Etiquetamento Penal preconiza a noção de atavismo.",
                  "A Escola da Criminologia Positivista baseia-se no paradigma etiológico."
            ],
            "respostaCorreta": 4,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa E."
      },
      {
            "id": "fgv2024-q68",
            "materia": "Noções de Criminologia",
            "enunciado": "Questão 68 — Pierri participou de um congresso sobre Criminologia. Nos grupos de trabalho, algumas apresentações de estudantes lhe chamaram a atenção. São elas: I. “O discurso Tolerância Zero surgiu a partir da política de segurança pública implementada na Colômbia a partir de 1994.” II. “O Direito Penal do Inimigo é a teoria cunhada pelo jurista alemão Claus Roxin que preconiza dois direitos penais.” III. “A Política Criminal Atuarial se baseia em análises quantitativas e previsões estatísticas com foco na prevenção do delito.” IV. “O Direito Penal Mínimo defende a limitação do poder punitivo com respeito aos direitos e às garantias fundamentais.” Analisando o conteúdo acima descrito, conclui-se que está correto o que se afirma em",
            "opcoes": [
                  "I, III e IV.",
                  "II, III e IV.",
                  "I, II e III.",
                  "IV, apenas.",
                  "III e IV, apenas."
            ],
            "respostaCorreta": 4,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa E."
      },
      {
            "id": "fgv2024-q69",
            "materia": "Noções de Criminologia",
            "enunciado": "Questão 69 — Com relação aos modelos de prevenção ao delito, assinale a afirmativa correta.",
            "opcoes": [
                  "A implementação de políticas públicas de saúde, de educação e de saneamento básico é compreendida como prevenção secundária ao delito.",
                  "Entende-se por prevenção primária o monitoramento de grupos sociais mais propensos à prática delitiva.",
                  "A prevenção terciária pretende evitar a reincidência criminal por meio de políticas voltadas à ressocialização do apenado.",
                  "O modelo de prevenção integral ou integrada preconiza a redução da criminalidade apenas por meio de políticas criminais.",
                  "Os programas de prevenção primária e secundária devem ser implementados pelas instituições policiais."
            ],
            "respostaCorreta": 2,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa C."
      },
      {
            "id": "fgv2024-q70",
            "materia": "Noções de Criminologia",
            "enunciado": "Questão 70 — Acerca do conceito de Criminologia e saberes penais afins, relacione os enunciados aos respectivos termos. I. Estudo empírico e interdisciplinar que se propõe a explicar as causas da criminalidade. II. Se refere ao conjunto de medidas e programas governamentais voltados à prevenção e à repressão do delito. III. Compreende o arcabouço de normas e princípios que estabelecem os crimes e suas respectivas sanções. ( ) Dogmática Penal ( ) Política Criminal ( ) Criminologia Assinale a opção que indica a relação correta, na ordem apresentada.",
            "opcoes": [
                  "III – II – I.",
                  "III – I – II.",
                  "II – III – I.",
                  "II – I – III.",
                  "I – II – III."
            ],
            "respostaCorreta": 0,
            "anulada": false,
            "explicacao": "Gabarito oficial definitivo FGV (Tipo 1): alternativa A."
      }
],
  };
}
