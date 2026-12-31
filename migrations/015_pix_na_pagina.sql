-- O Pix voltou a aparecer na própria página do pedido: guardamos o "copia e cola" para mostrar
-- o QR Code enquanto o pagamento está pendente. O e-mail do comprador não é guardado.
ALTER TABLE purchases ADD COLUMN pix_qr_code text;
