import {ChangeDetectionStrategy, Component, signal, inject, OnInit} from '@angular/core';
import {CommonModule} from '@angular/common';
import {AudioStorageService, SavedAudio} from './audio-storage.service';

type RiskLevel = 1 | 2 | 3 | 4;

interface AppState {
  nivel_risco: RiskLevel;
  motivo_classificacao: string;
  mensagem_usuario: string;
  acoes_recomendadas: string[];
  ui_mode: 'normal' | 'stealth';
  iniciar_gravacao_audio: boolean;
  salvar_localizacao: boolean;
  acionar_modo_silencioso: boolean;
  sugerir_alerta_contatos: boolean;
  sugerir_abrir_whatsapp: boolean;
  sugerir_abrir_mapa_policia: boolean;
  sugerir_ligar_emergencia: boolean;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-root',
  imports: [CommonModule],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements OnInit {
  audioStorage = inject(AudioStorageService);
  savedAudios = signal<SavedAudio[]>([]);
  mediaRecorder: MediaRecorder | null = null;
  audioChunks: BlobPart[] = [];

  currentState = signal<AppState | null>(null);
  isRecording = signal(false);
  locationSaved = signal(false);

  async ngOnInit() {
    await this.loadAudios();
  }

  async loadAudios() {
    const audios = await this.audioStorage.getAudios();
    this.savedAudios.set(audios);
  }

  reportSituation(situation: string) {
    let newState: AppState;

    if (situation === 'desconforto') {
      newState = {
        nivel_risco: 1,
        motivo_classificacao: 'Relato de desconforto ou assédio verbal.',
        mensagem_usuario: 'Mantenha a calma. Afaste-se se possível.',
        acoes_recomendadas: ['Vá para um local iluminado', 'Fique perto de outras pessoas'],
        ui_mode: 'normal',
        iniciar_gravacao_audio: false,
        salvar_localizacao: true,
        acionar_modo_silencioso: false,
        sugerir_alerta_contatos: false,
        sugerir_abrir_whatsapp: false,
        sugerir_abrir_mapa_policia: false,
        sugerir_ligar_emergencia: false,
      };
    } else if (situation === 'perseguicao') {
      newState = {
        nivel_risco: 2,
        motivo_classificacao: 'Relato de perseguição ou alguém seguindo.',
        mensagem_usuario: 'Você está sendo seguida. Vamos registrar evidências.',
        acoes_recomendadas: ['Entre em um estabelecimento comercial', 'Grave áudio discretamente'],
        ui_mode: 'stealth',
        iniciar_gravacao_audio: true,
        salvar_localizacao: true,
        acionar_modo_silencioso: true,
        sugerir_alerta_contatos: false,
        sugerir_abrir_whatsapp: false,
        sugerir_abrir_mapa_policia: true,
        sugerir_ligar_emergencia: false,
      };
    } else if (situation === 'ameaca') {
      newState = {
        nivel_risco: 3,
        motivo_classificacao: 'Ameaça explícita ou toque sem consentimento.',
        mensagem_usuario: 'Risco alto. Alerte seus contatos imediatamente.',
        acoes_recomendadas: ['Compartilhe sua localização', 'Prepare-se para ligar para emergência'],
        ui_mode: 'stealth',
        iniciar_gravacao_audio: true,
        salvar_localizacao: true,
        acionar_modo_silencioso: true,
        sugerir_alerta_contatos: true,
        sugerir_abrir_whatsapp: true,
        sugerir_abrir_mapa_policia: true,
        sugerir_ligar_emergencia: true,
      };
    } else {
      newState = {
        nivel_risco: 4,
        motivo_classificacao: 'Agressão em andamento ou perigo extremo.',
        mensagem_usuario: 'LIGUE PARA A POLÍCIA AGORA.',
        acoes_recomendadas: ['Ligue 190', 'Grite por socorro', 'Fuja se possível'],
        ui_mode: 'normal',
        iniciar_gravacao_audio: true,
        salvar_localizacao: true,
        acionar_modo_silencioso: false,
        sugerir_alerta_contatos: true,
        sugerir_abrir_whatsapp: false,
        sugerir_abrir_mapa_policia: false,
        sugerir_ligar_emergencia: true,
      };
    }

    this.currentState.set(newState);
    this.executeActions(newState);
  }

  executeActions(state: AppState) {
    if (state.salvar_localizacao) {
      this.locationSaved.set(true);
    }
  }

  toggleRecording() {
    if (this.isRecording()) {
      this.stopRecording();
    } else {
      this.startRecording();
    }
  }

  async startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      
      let mimeType = '';
      const types = ['audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm;codecs=opus', 'audio/webm'];
      for (const type of types) {
        if (MediaRecorder.isTypeSupported(type)) {
          mimeType = type;
          break;
        }
      }

      this.mediaRecorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      this.audioChunks = [];

      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          this.audioChunks.push(event.data);
        }
      };

      this.mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(this.audioChunks, { type: mimeType || 'audio/webm' });
        await this.audioStorage.saveAudio(audioBlob);
        await this.loadAudios();
        stream.getTracks().forEach(track => track.stop());
      };

      this.mediaRecorder.start();
      this.isRecording.set(true);
    } catch (err) {
      console.error('Erro ao acessar microfone:', err);
    }
  }

  stopRecording() {
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
      this.isRecording.set(false);
    }
  }

  async shareAudio(audio: SavedAudio) {
    const mimeType = audio.blob.type || 'audio/webm';
    let ext = 'ogg'; // Default to ogg which WhatsApp supports well for voice notes
    if (mimeType.includes('mp4')) {
      ext = 'm4a';
    } else if (mimeType.includes('ogg')) {
      ext = 'ogg';
    } else if (mimeType.includes('webm')) {
      ext = 'ogg'; // WhatsApp handles webm audio better when extension is .ogg
    }

    const file = new File([audio.blob], `evidencia-${audio.id}.${ext}`, { type: mimeType });

    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: 'Evidência de Segurança',
          text: 'Estou enviando uma gravação de segurança. Por favor, ouça.',
          files: [file]
        });
      } else {
        this.fallbackShare(audio, ext);
      }
    } catch (error: any) {
      if (error.name === 'AbortError' || (error.message && error.message.includes('canceled'))) {
        console.log('Compartilhamento cancelado pelo usuário.');
        return;
      }
      console.error('Erro ao compartilhar áudio', error);
      this.fallbackShare(audio, ext);
    }
  }

  fallbackShare(audio: SavedAudio, ext: string) {
    try {
      const url = URL.createObjectURL(audio.blob);
      const a = document.createElement('a');
      a.style.display = 'none';
      a.href = url;
      a.download = `evidencia-${audio.id}.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      
      // Try to open WhatsApp after downloading
      const message = encodeURIComponent('Preciso de ajuda! Baixei uma gravação de áudio como evidência e vou enviar a seguir.');
      window.open(`https://api.whatsapp.com/send?text=${message}`, '_blank');
    } catch (e) {
      console.error('Erro no fallback de download', e);
    }
  }

  async syncAudio(id: number) {
    // Mock Firebase sync
    await new Promise(resolve => setTimeout(resolve, 1000));
    await this.audioStorage.markAsSynced(id);
    await this.loadAudios();
  }

  reset() {
    this.currentState.set(null);
    this.isRecording.set(false);
    this.locationSaved.set(false);
  }

  openEmergency() {
    window.open('tel:190', '_self');
  }

  async openWhatsApp() {
    let message = 'Preciso de ajuda! Esta é uma mensagem de emergência.';
    
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 5000 });
      });
      const { latitude, longitude } = position.coords;
      message += ` Minha localização atual: https://www.google.com/maps?q=${latitude},${longitude}`;
    } catch (error) {
      console.error('Não foi possível obter a localização para o WhatsApp', error);
      message += ' (Não foi possível obter minha localização exata).';
    }

    const encodedMessage = encodeURIComponent(message);
    window.open(`https://api.whatsapp.com/send?text=${encodedMessage}`, '_blank');
  }

  openMaps() {
    window.open('https://www.google.com/maps/search/delegacia+de+policia', '_blank');
  }

  async deleteAudio(id: number) {
    await this.audioStorage.deleteAudio(id);
    await this.loadAudios();
  }
}
