import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-contact',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './contact.html',
  styleUrl: './contact.scss',
})
export class Contact {
  nombre = '';
  telefono = '';
  correo = '';
  asunto = '';
  mensaje = '';

  enviarWhatsApp() {
    const texto = `
Hola Grupo Getsemaní.

👤 Nombre:
${this.nombre}

📱 Teléfono:
${this.telefono}

📧 Correo:
${this.correo}

📌 Asunto:
${this.asunto}

📝 Mensaje:
${this.mensaje}
`;

    const numero = '527711105080';

    const url = `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;

    window.open(url, '_blank');
  }
}
