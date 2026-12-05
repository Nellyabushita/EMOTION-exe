const canvas = document.getElementById("art-canvas");
const context = canvas?.getContext("2d");

if (canvas && context) {
    let width = 0;
    let height = 0;
    let pixelRatio = 1;
    let particles = [];

    function resize() {
        pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
        width = window.innerWidth;
        height = window.innerHeight;
        canvas.width = width * pixelRatio;
        canvas.height = height * pixelRatio;
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
        const total = Math.min(90, Math.floor(width * height / 15000));
        particles = Array.from({ length: total }, (_, index) => ({
            x: Math.random() * width,
            y: Math.random() * height,
            radius: Math.random() * 1.2 + .25,
            vx: (Math.random() - .5) * .16,
            vy: (Math.random() - .5) * .16,
            color: ["154,92,255", "255,59,189", "93,134,255", "220,190,255"][index % 4]
        }));
    }

    function draw() {
        context.clearRect(0, 0, width, height);
        for (const particle of particles) {
            particle.x = (particle.x + particle.vx + width) % width;
            particle.y = (particle.y + particle.vy + height) % height;
            context.beginPath();
            context.arc(particle.x, particle.y, particle.radius * 3, 0, Math.PI * 2);
            context.fillStyle = `rgba(${particle.color},.04)`;
            context.fill();
            context.beginPath();
            context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
            context.fillStyle = `rgba(${particle.color},.7)`;
            context.fill();
        }
        requestAnimationFrame(draw);
    }

    window.addEventListener("resize", resize);
    resize();
    draw();
}
