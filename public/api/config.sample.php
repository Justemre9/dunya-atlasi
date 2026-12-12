<?php
/**
 * Veritabanı ayarları.
 * cPanel → "MySQL Database Wizard" ile oluşturduğun veritabanı adını, kullanıcıyı ve şifreyi yaz.
 * cPanel, adların başına hesap adını ekler (ör. emrefvhl_dunya).
 */
return [
    'db_dsn'  => 'mysql:host=localhost;dbname=emrefvhl_dunya;charset=utf8mb4',
    'db_user' => 'emrefvhl_dunya',
    'db_pass' => 'BURAYA_VERITABANI_SIFRESI',

    // Ziyaretçi IP'lerini saklamadan önce karıştırmak için rastgele uzun bir metin. Bir kez değiştir, sonra dokunma.
    'salt'    => 'BURAYA_RASTGELE_UZUN_BIR_METIN_YAZ',

    // Şifre sıfırlama e-postaları bu adresten gider (boş bırakılırsa no-reply@alan-adın).
    'mail_from' => '',
];
