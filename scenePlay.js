class ScenePlay extends Phaser.Scene {

    constructor() {
        super({ key: 'ScenePlay' });
    }

    preload() {
        this.load.image('background',  'assets/background.png');
        this.load.image('coin_panel',  'assets/coin_panel.png');
        this.load.image('button_play', 'assets/button_play.png');
        this.load.image('ground',      'assets/ground.png');
        this.load.spritesheet('player', 'assets/player.png', {
            frameWidth: 32,
            frameHeight: 48
        });
        this.load.image('coin',  'assets/coin.png');
        this.load.image('enemy', 'assets/enemy.png');

        this.load.audio('snd_coin',   'assets/snd_coin.wav');
        this.load.audio('snd_jump',   'assets/snd_jump.wav');
        this.load.audio('snd_touch',  'assets/snd_touch.wav');
        this.load.audio('snd_walk',   'assets/snd_walk.wav');
        this.load.audio('music_play', 'assets/music_play.wav');
    }

    create() {
        screenWidth  = this.scale.width;
        screenHeight = this.scale.height;
        centerX      = screenWidth  / 2;
        centerY      = screenHeight / 2;

        // ── Konstanta game ───────────────────────────────────────────
        this.MAX_LEVEL = 5;   // <-- ubah angka ini untuk ganti jumlah level

        this.currentLevel = 1;
        this.isPlaying    = false;

        this.maxHP     = 5;
        this.currentHP = this.maxHP;

        // Skor TOTAL akumulasi semua level (tidak direset saat ganti level)
        this.totalScore = 0;
        // Skor koin level saat ini (direset tiap level untuk logika "semua koin habis")
        this.levelScore = 0;

        this.sfxCoin  = this.sound.add('snd_coin');
        this.sfxJump  = this.sound.add('snd_jump');
        this.sfxTouch = this.sound.add('snd_touch');
        this.sfxWalk  = this.sound.add('snd_walk', { loop: true, volume: 0 });
        this.sfxWalk.play();
        this.music = this.sound.add('music_play', { loop: true, volume: 0.4 });

        this.bg = this.add.image(centerX, centerY, 'background')
            .setDisplaySize(screenWidth, screenHeight);

        this.coinPanel = this.add.image(60, 28, 'coin_panel')
            .setScale(0.7)
            .setScrollFactor(0)
            .setDepth(10);

        this.coinText = this.add.text(88, 18, '0', {
            fontSize: '18px',
            fill: '#ffffff',
            fontFamily: 'Arial',
            fontStyle: 'bold'
        }).setScrollFactor(0).setDepth(10);

        this.createHPBar();

        this.overlay = this.add.rectangle(
            centerX, centerY,
            screenWidth, screenHeight,
            0x000000, 0.65
        ).setDepth(20);

        this.buttonPlay = this.add.image(centerX, centerY, 'button_play')
            .setScale(1.0)
            .setDepth(21);

        this.buttonPlay.setInteractive();
        this.buttonPlay.on('pointerover', () => { this.buttonPlay.setScale(1.08); });
        this.buttonPlay.on('pointerout',  () => { this.buttonPlay.setScale(1.0); });

        this.buttonPlay.on('pointerup', () => {
            this.sfxTouch.play();
            this.music.play();

            // Animasi tombol mengecil lalu disembunyikan total
            this.tweens.add({
                targets: this.buttonPlay,
                scaleX: 0, scaleY: 0,
                duration: 250,
                ease: 'Power2',
                onComplete: () => {
                    this.buttonPlay.setVisible(false);
                }
            });

            this.tweens.add({
                targets: this.overlay,
                alpha: 0,
                duration: 250,
                delay: 150,
                ease: 'Power2',
                onComplete: () => { this.overlay.setVisible(false); }
            });

            this.physics.resume();
            this.isPlaying = true;
        });

        this.platforms    = this.physics.add.staticGroup();
        this.coinParticles = this.add.particles(0, 0, 'coin', {
            speed: { min: 80, max: 200 },
            scale: { start: 0.5, end: 0 },
            lifespan: 500,
            gravityY: 300,
            emitting: false
        });

        this.enemies = this.physics.add.group();

        this.player = this.physics.add.sprite(centerX, centerY - 80, 'player');
        this.player.setBounce(0.2);
        this.player.setCollideWorldBounds(true);

        this.anims.create({
            key: 'left',
            frames: this.anims.generateFrameNumbers('player', { start: 0, end: 3 }),
            frameRate: 10, repeat: -1
        });
        this.anims.create({
            key: 'right',
            frames: this.anims.generateFrameNumbers('player', { start: 5, end: 8 }),
            frameRate: 10, repeat: -1
        });
        this.anims.create({
            key: 'front',
            frames: [{ key: 'player', frame: 4 }],
            frameRate: 20
        });

        this.cursors = this.input.keyboard.createCursorKeys();

        this.coins = this.physics.add.group({
            key: 'coin',
            repeat: 9,
            setXY: { x: 50, y: 0, stepX: 43 }
        });
        this.coins.children.iterate((coin) => {
            coin.setBounceY(Phaser.Math.FloatBetween(0.3, 0.8));
        });

        this.prepareWorld();

        this.physics.add.collider(this.player, this.platforms);
        this.physics.add.collider(this.coins,   this.platforms);
        this.physics.add.collider(this.enemies, this.platforms);
        this.physics.add.overlap(this.player, this.coins,   this.collectCoin, null, this);
        this.physics.add.overlap(this.player, this.enemies, this.hitEnemy,    null, this);

        this.physics.pause();

        this.scale.on('resize', this.onResize, this);
    }

    // ─────────────────────────────────────────────────────────────────
    //  HP BAR
    // ─────────────────────────────────────────────────────────────────
    createHPBar() {
        if (this.hpContainer) this.hpContainer.destroy();

        var barW = 120;
        var barH = 16;
        var padX = 16;
        var posX = screenWidth - barW - padX - 40;
        var posY = 14;

        this.hpContainer = this.add.container(posX, posY).setDepth(10).setScrollFactor(0);

        var hpLabel = this.add.text(-2, 0, '❤ HP', {
            fontSize: '13px',
            fill: '#ff6b6b',
            fontFamily: 'Arial',
            fontStyle: 'bold'
        });

        this.hpBarBg = this.add.rectangle(0, 18, barW, barH, 0x555555).setOrigin(0, 0);
        this.hpBar   = this.add.rectangle(0, 18, barW, barH, 0x44dd44).setOrigin(0, 0);

        this.hpBarBorder = this.add.rectangle(0, 18, barW, barH, 0xffffff, 0)
            .setOrigin(0, 0)
            .setStrokeStyle(2, 0xffffff, 0.8);

        this.hpBarText = this.add.text(barW / 2, 18 + barH / 2, `${this.currentHP}/${this.maxHP}`, {
            fontSize: '11px',
            fill: '#ffffff',
            fontFamily: 'Arial',
            fontStyle: 'bold'
        }).setOrigin(0.5, 0.5);

        this.hpContainer.add([hpLabel, this.hpBarBg, this.hpBar, this.hpBarBorder, this.hpBarText]);
    }

    updateHPBar() {
        var ratio = this.currentHP / this.maxHP;
        var barW  = 120;
        this.hpBar.width = barW * ratio;

        if (ratio > 0.6)       this.hpBar.setFillStyle(0x44dd44);
        else if (ratio > 0.3)  this.hpBar.setFillStyle(0xffcc00);
        else                   this.hpBar.setFillStyle(0xff3333);

        this.hpBarText.setText(`${this.currentHP}/${this.maxHP}`);

        this.tweens.add({
            targets: this.hpContainer,
            x: this.hpContainer.x + 4,
            duration: 50,
            yoyo: true,
            repeat: 3,
            ease: 'Sine.easeInOut'
        });
    }

    // ─────────────────────────────────────────────────────────────────
    //  RESIZE
    // ─────────────────────────────────────────────────────────────────
    onResize(gameSize) {
        screenWidth  = gameSize.width;
        screenHeight = gameSize.height;
        centerX      = screenWidth  / 2;
        centerY      = screenHeight / 2;

        if (this.bg)      this.bg.setPosition(centerX, centerY).setDisplaySize(screenWidth, screenHeight);
        if (this.overlay) this.overlay.setPosition(centerX, centerY).setSize(screenWidth, screenHeight);
    }

    // ─────────────────────────────────────────────────────────────────
    //  UPDATE LOOP
    // ─────────────────────────────────────────────────────────────────
    update() {
        if (!this.isPlaying) return;

        if (this.cursors.up.isDown && this.player.body.touching.down) {
            this.player.setVelocityY(-480);
            this.sfxJump.play();
        }

        if (this.cursors.right.isDown) {
            this.player.setVelocityX(220);
            this.player.anims.play('right', true);
            this.sfxWalk.setVolume(1);
        } else if (this.cursors.left.isDown) {
            this.player.setVelocityX(-220);
            this.player.anims.play('left', true);
            this.sfxWalk.setVolume(1);
        } else {
            this.player.setVelocityX(0);
            this.player.anims.play('front', true);
            this.sfxWalk.setVolume(0);
        }

        this.enemies.children.iterate((enemy) => {
            if (!enemy || !enemy.active) return;
            if (enemy.body.velocity.x === 0) {
                enemy.setVelocityX(Phaser.Math.Between(60, 120) * (Math.random() > 0.5 ? 1 : -1));
            }
            if (enemy.body.blocked.left)  enemy.setVelocityX(90);
            if (enemy.body.blocked.right) enemy.setVelocityX(-90);
        });
    }

    // ─────────────────────────────────────────────────────────────────
    //  WORLD BUILDER
    // ─────────────────────────────────────────────────────────────────
    prepareWorld() {
        this.platforms.clear(true, true);
        this.enemies.clear(true, true);

        var sw = screenWidth;
        var sh = screenHeight;

        // Ground tiles
        var tileW     = 53;
        var tileCount = Math.ceil(sw / tileW) + 1;
        for (var i = 0; i < tileCount; i++) {
            this.platforms.create(tileW / 2 + i * tileW, sh - 9, 'ground');
        }

        // ─── LEVEL 1 ───────────────────────────────────────────────
        if (this.currentLevel === 1) {
            this.platforms.create(sw * 0.20,       sh - sh * 0.18, 'ground');
            this.platforms.create(sw * 0.20 + 53,  sh - sh * 0.18, 'ground');
            this.platforms.create(sw * 0.20 + 106, sh - sh * 0.18, 'ground');

            this.platforms.create(sw * 0.55,       sh - sh * 0.30, 'ground');
            this.platforms.create(sw * 0.55 + 53,  sh - sh * 0.30, 'ground');

            this.platforms.create(sw * 0.10,       sh - sh * 0.42, 'ground');
            this.platforms.create(sw * 0.10 + 53,  sh - sh * 0.42, 'ground');

            this.platforms.create(sw * 0.70,       sh - sh * 0.48, 'ground');
            this.platforms.create(sw * 0.70 + 53,  sh - sh * 0.48, 'ground');
        }

        // ─── LEVEL 2 ───────────────────────────────────────────────
        else if (this.currentLevel === 2) {
            this.platforms.create(sw * 0.10,       sh - sh * 0.18, 'ground');
            this.platforms.create(sw * 0.10 + 53,  sh - sh * 0.18, 'ground');

            this.platforms.create(sw * 0.35,       sh - sh * 0.28, 'ground');
            this.platforms.create(sw * 0.35 + 53,  sh - sh * 0.28, 'ground');
            this.platforms.create(sw * 0.35 + 106, sh - sh * 0.28, 'ground');

            this.platforms.create(sw * 0.65,       sh - sh * 0.36, 'ground');
            this.platforms.create(sw * 0.65 + 53,  sh - sh * 0.36, 'ground');

            this.platforms.create(sw * 0.25,       sh - sh * 0.46, 'ground');
            this.platforms.create(sw * 0.25 + 53,  sh - sh * 0.46, 'ground');
            this.platforms.create(sw * 0.25 + 106, sh - sh * 0.46, 'ground');

            this.platforms.create(sw * 0.55,       sh - sh * 0.54, 'ground');
            this.platforms.create(sw * 0.55 + 53,  sh - sh * 0.54, 'ground');
        }

        // ─── LEVEL 3 ───────────────────────────────────────────────
        else if (this.currentLevel === 3) {
            this.platforms.create(sw * 0.08,       sh - sh * 0.18, 'ground');
            this.platforms.create(sw * 0.08 + 53,  sh - sh * 0.18, 'ground');
            this.platforms.create(sw * 0.08 + 106, sh - sh * 0.18, 'ground');

            this.platforms.create(sw * 0.35,       sh - sh * 0.28, 'ground');
            this.platforms.create(sw * 0.35 + 53,  sh - sh * 0.28, 'ground');

            this.platforms.create(sw * 0.60,       sh - sh * 0.22, 'ground');
            this.platforms.create(sw * 0.60 + 53,  sh - sh * 0.22, 'ground');

            this.platforms.create(sw * 0.15,       sh - sh * 0.40, 'ground');
            this.platforms.create(sw * 0.15 + 53,  sh - sh * 0.40, 'ground');

            this.platforms.create(sw * 0.48,       sh - sh * 0.46, 'ground');
            this.platforms.create(sw * 0.48 + 53,  sh - sh * 0.46, 'ground');
            this.platforms.create(sw * 0.48 + 106, sh - sh * 0.46, 'ground');

            this.platforms.create(sw * 0.75,       sh - sh * 0.54, 'ground');
            this.platforms.create(sw * 0.75 + 53,  sh - sh * 0.54, 'ground');

            // 1 enemy di level 3
            var enemy3 = this.enemies.create(Phaser.Math.Between(60, sw - 60), 50, 'enemy');
            enemy3.setBounce(0.2);
            enemy3.setCollideWorldBounds(true);
            enemy3.setVelocityX(Phaser.Math.Between(70, 110) * (Math.random() > 0.5 ? 1 : -1));
        }

        // ─── LEVEL 4 ───────────────────────────────────────────────
        else if (this.currentLevel === 4) {
            this.platforms.create(sw * 0.12,       sh - sh * 0.20, 'ground');
            this.platforms.create(sw * 0.12 + 53,  sh - sh * 0.20, 'ground');

            this.platforms.create(sw * 0.40,       sh - sh * 0.15, 'ground');
            this.platforms.create(sw * 0.40 + 53,  sh - sh * 0.15, 'ground');
            this.platforms.create(sw * 0.40 + 106, sh - sh * 0.15, 'ground');

            this.platforms.create(sw * 0.68,       sh - sh * 0.25, 'ground');
            this.platforms.create(sw * 0.68 + 53,  sh - sh * 0.25, 'ground');

            this.platforms.create(sw * 0.22,       sh - sh * 0.38, 'ground');
            this.platforms.create(sw * 0.22 + 53,  sh - sh * 0.38, 'ground');
            this.platforms.create(sw * 0.22 + 106, sh - sh * 0.38, 'ground');

            this.platforms.create(sw * 0.55,       sh - sh * 0.48, 'ground');
            this.platforms.create(sw * 0.55 + 53,  sh - sh * 0.48, 'ground');

            this.platforms.create(sw * 0.80,       sh - sh * 0.55, 'ground');
            this.platforms.create(sw * 0.80 + 53,  sh - sh * 0.55, 'ground');

            // 2 enemies di level 4
            for (var e4 = 0; e4 < 2; e4++) {
                var en4 = this.enemies.create(Phaser.Math.Between(60, sw - 60), 50, 'enemy');
                en4.setBounce(0.2);
                en4.setCollideWorldBounds(true);
                en4.setVelocityX(Phaser.Math.Between(80, 120) * (Math.random() > 0.5 ? 1 : -1));
            }
        }

        // ─── LEVEL 5 (FINAL) ───────────────────────────────────────
        else {
            this.platforms.create(sw * 0.08,       sh - sh * 0.15, 'ground');
            this.platforms.create(sw * 0.08 + 53,  sh - sh * 0.15, 'ground');
            this.platforms.create(sw * 0.08 + 106, sh - sh * 0.15, 'ground');

            this.platforms.create(sw * 0.30,       sh - sh * 0.25, 'ground');
            this.platforms.create(sw * 0.30 + 53,  sh - sh * 0.25, 'ground');

            this.platforms.create(sw * 0.55,       sh - sh * 0.18, 'ground');
            this.platforms.create(sw * 0.55 + 53,  sh - sh * 0.18, 'ground');
            this.platforms.create(sw * 0.55 + 106, sh - sh * 0.18, 'ground');

            this.platforms.create(sw * 0.18,       sh - sh * 0.40, 'ground');
            this.platforms.create(sw * 0.18 + 53,  sh - sh * 0.40, 'ground');

            this.platforms.create(sw * 0.42,       sh - sh * 0.46, 'ground');
            this.platforms.create(sw * 0.42 + 53,  sh - sh * 0.46, 'ground');
            this.platforms.create(sw * 0.42 + 106, sh - sh * 0.46, 'ground');

            this.platforms.create(sw * 0.72,       sh - sh * 0.52, 'ground');
            this.platforms.create(sw * 0.72 + 53,  sh - sh * 0.52, 'ground');

            // 3 enemies di level 5
            for (var e5 = 0; e5 < 3; e5++) {
                var en5 = this.enemies.create(Phaser.Math.Between(60, sw - 60), 50, 'enemy');
                en5.setBounce(0.2);
                en5.setCollideWorldBounds(true);
                en5.setVelocityX(Phaser.Math.Between(90, 130) * (Math.random() > 0.5 ? 1 : -1));
            }
        }

        this.platforms.refresh();

        // Reset skor LEVEL (bukan total) — koin lama tetap tersimpan di totalScore
        this.levelScore = 0;

        if (this.coins) this.coins.clear(true, true);

        var coinCount = 10;
        var stepX     = (screenWidth - 80) / coinCount;
        this.coins = this.physics.add.group({
            key: 'coin',
            repeat: coinCount - 1,
            setXY: { x: 40, y: 0, stepX: stepX }
        });
        this.coins.children.iterate((coin) => {
            coin.setBounceY(Phaser.Math.FloatBetween(0.3, 0.7));
        });

        this.physics.add.collider(this.coins,   this.platforms);
        this.physics.add.collider(this.enemies, this.platforms);
        this.physics.add.overlap(this.player, this.coins,   this.collectCoin, null, this);
        this.physics.add.overlap(this.player, this.enemies, this.hitEnemy,    null, this);
    }

    // ─────────────────────────────────────────────────────────────────
    //  COLLECT COIN
    // ─────────────────────────────────────────────────────────────────
    collectCoin(player, coin) {
        coin.disableBody(true, true);

        this.levelScore  += 10;
        this.totalScore  += 10;                          // akumulasi semua level
        this.coinText.setText(String(this.totalScore));  // tampilkan total
        this.coinParticles.emitParticleAt(coin.x, coin.y, 8);
        this.sfxCoin.play();

        if (this.coins.countActive(true) === 0) {
            this.physics.pause();

            // Cek apakah ini level terakhir
            if (this.currentLevel >= this.MAX_LEVEL) {
                this.overlay.setAlpha(0);
                this.overlay.setVisible(true);
                this.tweens.add({
                    targets: this.overlay,
                    alpha: 0.7,
                    duration: 400,
                    ease: 'Power2',
                    onComplete: () => { this.showGameClear(); }
                });
            } else {
                this.currentLevel += 1;

                this.overlay.setAlpha(0);
                this.overlay.setVisible(true);
                this.tweens.add({
                    targets: this.overlay,
                    alpha: 0.7,
                    duration: 400,
                    ease: 'Power2',
                    onComplete: () => { this.newLevelTransition(); }
                });
            }
        }
    }

    // ─────────────────────────────────────────────────────────────────
    //  LEVEL TRANSITION
    // ─────────────────────────────────────────────────────────────────
    newLevelTransition() {
        var levelText = this.add.text(centerX, centerY, 'LEVEL ' + this.currentLevel, {
            fontSize: '56px',
            fill: '#FFD700',
            fontFamily: 'Arial',
            fontStyle: 'bold',
            stroke: '#000000',
            strokeThickness: 8
        }).setOrigin(0.5).setDepth(25);

        this.tweens.add({
            targets: [this.overlay, levelText],
            alpha: 0,
            duration: 600,
            delay: 900,
            ease: 'Power2',
            onComplete: () => {
                this.overlay.setVisible(false);
                levelText.destroy();

                this.player.setPosition(centerX, 80);
                this.player.setVelocity(0, 0);
                this.player.clearTint();

                this.prepareWorld();
                this.physics.resume();
            }
        });
    }

    // ─────────────────────────────────────────────────────────────────
    //  GAME CLEAR (semua level selesai)
    // ─────────────────────────────────────────────────────────────────
    showGameClear() {
        this.overlay.setAlpha(0.80);
        this.overlay.setVisible(true);
        this.music.stop();
        this.sfxWalk.setVolume(0);

        // Judul
        this.add.text(centerX, centerY - 110, '🎉 SELAMAT! 🎉', {
            fontSize: '48px',
            fill: '#FFD700',
            fontFamily: 'Arial',
            fontStyle: 'bold',
            stroke: '#000000',
            strokeThickness: 8
        }).setOrigin(0.5).setDepth(30);

        this.add.text(centerX, centerY - 50, 'GAME CLEAR!', {
            fontSize: '64px',
            fill: '#00ff88',
            fontFamily: 'Arial',
            fontStyle: 'bold',
            stroke: '#000000',
            strokeThickness: 10
        }).setOrigin(0.5).setDepth(30);

        // Info level & skor
        this.add.text(centerX, centerY + 20, 'Level Diselesaikan: ' + this.MAX_LEVEL + ' / ' + this.MAX_LEVEL, {
            fontSize: '22px',
            fill: '#ffffff',
            fontFamily: 'Arial'
        }).setOrigin(0.5).setDepth(30);

        this.add.text(centerX, centerY + 55, 'Total Skor: ' + this.totalScore, {
            fontSize: '28px',
            fill: '#FFD700',
            fontFamily: 'Arial',
            fontStyle: 'bold'
        }).setOrigin(0.5).setDepth(30);

        // Tombol main lagi
        var restartBtn = this.add.text(centerX, centerY + 115, '[ MAIN LAGI ]', {
            fontSize: '24px',
            fill: '#ffffff',
            fontFamily: 'Arial',
            fontStyle: 'bold',
            backgroundColor: '#1a6e3c',
            padding: { x: 20, y: 10 }
        }).setOrigin(0.5).setDepth(30).setInteractive();

        restartBtn.on('pointerover', () => restartBtn.setStyle({ fill: '#FFD700' }));
        restartBtn.on('pointerout',  () => restartBtn.setStyle({ fill: '#ffffff' }));
        restartBtn.on('pointerup',   () => this.scene.restart());
    }

    // ─────────────────────────────────────────────────────────────────
    //  HIT ENEMY
    // ─────────────────────────────────────────────────────────────────
    hitEnemy(player, enemy) {
        if (!this.isPlaying) return;

        this.isPlaying = false;

        player.setTint(0xff4444);
        player.anims.play('front');
        this.sfxWalk.setVolume(0);

        this.currentHP = Math.max(0, this.currentHP - 1);
        this.updateHPBar();

        if (this.currentHP <= 0) {
            this.physics.pause();
            this.showGameOver();
        } else {
            player.setVelocityX(player.x < enemy.x ? -250 : 250);
            player.setVelocityY(-300);

            this.time.delayedCall(1200, () => {
                player.clearTint();
                this.isPlaying = true;
            });
        }
    }

    // ─────────────────────────────────────────────────────────────────
    //  GAME OVER
    // ─────────────────────────────────────────────────────────────────
    showGameOver() {
        this.overlay.setAlpha(0.75);
        this.overlay.setVisible(true);
        this.sfxWalk.setVolume(0);

        this.add.text(centerX, centerY - 70, 'GAME OVER', {
            fontSize: '64px',
            fill: '#ff3333',
            fontFamily: 'Arial',
            fontStyle: 'bold',
            stroke: '#000000',
            strokeThickness: 10
        }).setOrigin(0.5).setDepth(30);

        // Tampilkan level yang dicapai
        this.add.text(centerX, centerY + 5, 'Level: ' + this.currentLevel + ' / ' + this.MAX_LEVEL, {
            fontSize: '22px',
            fill: '#ffffff',
            fontFamily: 'Arial'
        }).setOrigin(0.5).setDepth(30);

        // Tampilkan TOTAL skor semua level (bukan hanya level terakhir)
        this.add.text(centerX, centerY + 40, 'Total Skor: ' + this.totalScore, {
            fontSize: '28px',
            fill: '#FFD700',
            fontFamily: 'Arial',
            fontStyle: 'bold'
        }).setOrigin(0.5).setDepth(30);

        var restartBtn = this.add.text(centerX, centerY + 100, '[ MAIN LAGI ]', {
            fontSize: '24px',
            fill: '#ffffff',
            fontFamily: 'Arial',
            fontStyle: 'bold',
            backgroundColor: '#333333',
            padding: { x: 20, y: 10 }
        }).setOrigin(0.5).setDepth(30).setInteractive();

        restartBtn.on('pointerover', () => restartBtn.setStyle({ fill: '#FFD700' }));
        restartBtn.on('pointerout',  () => restartBtn.setStyle({ fill: '#ffffff' }));
        restartBtn.on('pointerup',   () => this.scene.restart());
    }
}