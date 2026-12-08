// Constantes do jogo. Para ajustar altura, velocidade ou câmera,
// mexa só aqui: nenhum outro arquivo guarda esses números.

// -- Jogador -- 
export const ALTURA_JOGADOR = 1.7 // metros (unica fonte da altura)
export const RAIO_JOGADOR = 0.4 // "Largua" usada nas colisões 

// -- Movimento -- 
export const VELOCIDADE_ANDAR = 5      // metros por segundo 
export const VELOCIDADE_CORRER = 9    // com Shift pressionado 
export const SUAVIDADE_GIRO = 12     // quanto maior, mais rapido corpo vira 

// --- Camerá de terceira pessoa --- 
export const CAMERA_DISTANCIA = 6     // distância inicial atrás do jogador 
export const CAMERA_DISTANCIA_MIN = 3 
export const CAMERA_DISTANCIA_MAX = 14 
export const CAMERA_ALTURA_ALVO = 0.85  // fração da altura que a câmera mira  (0.85 = peito/cabeça)]
export const CAMERA_SENSIBILIDADE = 0.005 // giro do mouse 
export const CAMERA_ANGULO_MIN = 0.15 // limite de olhar para cima/baixo (radianos)
export const CAMERA_ANGULO_MAX = 1.35

// --- Proximidade das lojas (SÓ para a vitrine, não é colisão) ---
export const PROXIMIDADE_ENTRAR = 6 // metros: a vitrine aparece
export const PROXIMIDADE_SAIR = 8 // metros: a vitrine some

// --- Posição inicial (praça central, perto da fonte) ---
export const POSICAO_INICIAL = [0, 0, 14]