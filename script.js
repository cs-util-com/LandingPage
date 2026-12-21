// Main script file

// An http(s) URL, trimmed, or '' for anything else: the same check as
// scripts/render-static.mjs, so the live cards link where the static ones do.
function webUrl(url) {
    const text = typeof url === 'string' ? url.trim() : '';
    return /^https?:\/\//i.test(text) ? text : '';
}

document.addEventListener('DOMContentLoaded', () => {
    console.log('Landing page script loaded.');

    // Hero Section Animations
    const heroTitleSpans = document.querySelectorAll('.hero-title span');
    heroTitleSpans.forEach((span, index) => {
        span.style.animationDelay = `${index * 50}ms`;
    });

    // CTA Button Smooth Scroll
    const ctaButton = document.getElementById('cta-show-projects');
    const projectsSection = document.getElementById('projects');

    if (ctaButton && projectsSection) {
        ctaButton.addEventListener('click', () => {
            projectsSection.scrollIntoView({ behavior: 'smooth' });
        });

        // CTA Tilt Effect (using a simplified approach without external library first)
        ctaButton.addEventListener('mousemove', (e) => {
            const rect = ctaButton.getBoundingClientRect();
            const x = e.clientX - rect.left - rect.width / 2;
            const y = e.clientY - rect.top - rect.height / 2;

            const rotateX = (y / rect.height) * -10; // Max 5 degrees, inverted
            const rotateY = (x / rect.width) * 10;  // Max 5 degrees

            ctaButton.style.transform = `perspective(500px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-3px)`;
        });

        ctaButton.addEventListener('mouseleave', () => {
            ctaButton.style.transform = 'perspective(500px) rotateX(0deg) rotateY(0deg) translateY(-3px)'; // Keep the hover lift
        });
         ctaButton.addEventListener('mouseout', () => { // Reset if mouse leaves window entirely
            ctaButton.style.transform = 'perspective(500px) rotateX(0deg) rotateY(0deg) translateY(0px)';
        });
    }

    // Add one more animated blob dynamically as per spec example
    const heroSection = document.getElementById('hero');
    if (heroSection) {
        const dynamicBlob = document.createElement('div');
        dynamicBlob.classList.add('animated-blob');
        // Initial position to avoid flash at 0,0 before animation takes over
        dynamicBlob.style.transform = 'translate(10vw, 10vh) scale(1)'; 
        heroSection.appendChild(dynamicBlob);
    }

    // Projects Section Logic
    const projectsGrid = document.getElementById('projects-grid');
    const projectsError = document.getElementById('projects-error');
    const GITHUB_API_URL = 'https://api.github.com/users/cs-util-com/repos?per_page=100&sort=updated';

    function openInNewTab(url) {
        window.open(url, '_blank', 'noopener,noreferrer');
    }

    // A card opens its project on a click (outside its own links) and on
    // Enter or Space: for the live cards and for the static ones the page
    // ships with.
    function wireProjectCard(card, projectUrl) {
        card.addEventListener('click', (event) => {
            if (event.target.closest('a')) {
                return;
            }
            openInNewTab(projectUrl);
        });

        card.addEventListener('keydown', (event) => {
            if (event.target !== card) {
                return;
            }
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                openInNewTab(projectUrl);
            }
        });
    }

    async function fetchProjects() {
        try {
            const response = await fetch(GITHUB_API_URL);
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            const repos = await response.json();
            displayProjects(repos);
        } catch (error) {
            console.error('Failed to fetch projects:', error);
            // The page ships a static copy of the list (scripts/render-static.mjs):
            // keep it when the live fetch fails.
            const staticCards = projectsGrid ? projectsGrid.querySelectorAll('.project-card') : [];
            if (staticCards.length > 0) {
                staticCards.forEach((card) => {
                    if (card.dataset.projectUrl) wireProjectCard(card, card.dataset.projectUrl);
                });
                observeProjectCards();
                return;
            }
            if (projectsError) projectsError.classList.remove('hidden');
            if (projectsGrid) projectsGrid.classList.add('hidden');
        }
    }

    function displayProjects(repos) {
        if (!projectsGrid) return;
        projectsGrid.innerHTML = ''; // Clear existing

        repos.forEach(repo => {
            const card = document.createElement('div');
            card.classList.add('project-card', 'glass3d');

            const homepageUrl = webUrl(repo.homepage);
            const githubUrl = webUrl(repo.html_url);
            const projectUrl = homepageUrl || githubUrl;

            const title = document.createElement('h3');
            title.textContent = repo.name;

            const description = document.createElement('p');
            description.textContent = repo.description || 'No description available.';

            const meta = document.createElement('div');
            meta.classList.add('meta');
            const createdAt = new Date(repo.created_at).toLocaleDateString('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).replace(/-/g, ' ');
            const updatedAt = new Date(repo.updated_at).toLocaleDateString('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).replace(/-/g, ' ');
            meta.innerHTML = `Created: ${createdAt}<br>Updated: ${updatedAt}`;

            card.appendChild(title);
            card.appendChild(description);
            card.appendChild(meta);
            if (githubUrl) {
                const link = document.createElement('a');
                link.href = githubUrl;
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
                link.textContent = 'View on GitHub';
                card.appendChild(link);
            }
            // Add website link if provided in the repo details
            if (homepageUrl) {
                const siteLink = document.createElement('a');
                siteLink.href = homepageUrl;
                siteLink.target = '_blank';
                siteLink.rel = 'noopener noreferrer';
                siteLink.textContent = 'Open Project';
                card.appendChild(siteLink);
            }

            if (projectUrl) {
                card.classList.add('is-clickable');
                card.tabIndex = 0;
                card.setAttribute('role', 'link');
                card.setAttribute('aria-label', `Open ${repo.name} project in a new tab`);
                wireProjectCard(card, projectUrl);
            }
            projectsGrid.appendChild(card);
        });

        observeProjectCards();
    }

    function observeProjectCards() {
        const projectCards = document.querySelectorAll('.project-card');
        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('visible');
                    // Tilt effect for project cards
                    entry.target.addEventListener('mousemove', (e) => {
                        const rect = entry.target.getBoundingClientRect();
                        const x = e.clientX - rect.left - rect.width / 2;
                        const y = e.clientY - rect.top - rect.height / 2;
                        const rotateX = (y / rect.height) * -14; // Max 7 degrees
                        const rotateY = (x / rect.width) * 14;  // Max 7 degrees
                        entry.target.style.setProperty('--rx', `${rotateX}deg`);
                        entry.target.style.setProperty('--ry', `${rotateY}deg`);
                    });
                    entry.target.addEventListener('mouseleave', () => {
                        entry.target.style.setProperty('--rx', '0deg');
                        entry.target.style.setProperty('--ry', '0deg');
                    });
                    observer.unobserve(entry.target); // Optional: stop observing once visible
                }
            });
        }, { threshold: 0.1 }); // Trigger when 10% of the card is visible

        projectCards.forEach(card => {
            observer.observe(card);
        });
    }

    // Initial data fetching
    fetchProjects();
});
