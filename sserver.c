/* sserver.c - Number Guessing Game Server (fork-based, sockets)
 * 
 * Description:
 *   A multi-client TCP server that hosts a number guessing game.
 *   The server picks a random number between 1 and 100. The client
 *   sends guesses and the server responds with "Too high!", "Too low!",
 *   or "Correct!" along with the number of attempts. Uses fork() to
 *   handle each client in a separate child process.
 *
 * Compile: gcc -o sserver sserver.c
 * Run:     ./sserver <port>
 * Example: ./sserver 9000
 */

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <sys/types.h>
#include <sys/socket.h>
#include <netinet/in.h>
#include <arpa/inet.h>
#include <signal.h>
#include <time.h>
#include <errno.h>

#define BUFFER_SIZE 256
#define MAX_NUMBER 100
#define MIN_NUMBER 1
#define BACKLOG 5

void handle_client(int client_fd, struct sockaddr_in client_addr);
void sigchld_handler(int sig);

int main(int argc, char *argv[]) {
    int server_fd, client_fd;
    struct sockaddr_in server_addr, client_addr;
    socklen_t addr_len = sizeof(client_addr);
    int port;
    int opt = 1;

    if (argc != 2) {
        fprintf(stderr, "Usage: %s <port>\n", argv[0]);
        exit(1);
    }

    port = atoi(argv[1]);

    /* Reap zombie child processes automatically */
    struct sigaction sa;
    sa.sa_handler = sigchld_handler;
    sigemptyset(&sa.sa_mask);
    sa.sa_flags = SA_RESTART;
    sigaction(SIGCHLD, &sa, NULL);

    /* Create socket */
    server_fd = socket(AF_INET, SOCK_STREAM, 0);
    if (server_fd < 0) {
        perror("socket");
        exit(1);
    }

    /* Allow port reuse */
    setsockopt(server_fd, SOL_SOCKET, SO_REUSEADDR, &opt, sizeof(opt));

    /* Bind */
    memset(&server_addr, 0, sizeof(server_addr));
    server_addr.sin_family = AF_INET;
    server_addr.sin_addr.s_addr = INADDR_ANY;
    server_addr.sin_port = htons(port);

    if (bind(server_fd, (struct sockaddr *)&server_addr, sizeof(server_addr)) < 0) {
        perror("bind");
        close(server_fd);
        exit(1);
    }

    /* Listen */
    if (listen(server_fd, BACKLOG) < 0) {
        perror("listen");
        close(server_fd);
        exit(1);
    }

    printf("=== Number Guessing Game Server ===\n");
    printf("Listening on port %d...\n", port);
    printf("Waiting for players to connect...\n\n");

    /* Seed random number generator */
    srand(time(NULL));

    /* Accept loop */
    while (1) {
        client_fd = accept(server_fd, (struct sockaddr *)&client_addr, &addr_len);
        if (client_fd < 0) {
            if (errno == EINTR)
                continue;  /* interrupted by signal, retry */
            perror("accept");
            continue;
        }

        printf("Player connected from %s:%d\n",
               inet_ntoa(client_addr.sin_addr), ntohs(client_addr.sin_port));

        pid_t pid = fork();
        if (pid < 0) {
            perror("fork");
            close(client_fd);
        } else if (pid == 0) {
            /* Child process - handle the game */
            close(server_fd);
            handle_client(client_fd, client_addr);
            close(client_fd);
            exit(0);
        } else {
            /* Parent - close client fd and continue accepting */
            close(client_fd);
        }
    }

    close(server_fd);
    return 0;
}

void handle_client(int client_fd, struct sockaddr_in client_addr) {
    char buffer[BUFFER_SIZE];
    int secret = (rand() % MAX_NUMBER) + MIN_NUMBER;
    int guess;
    int attempts = 0;
    int n;

    /* Send welcome message */
    snprintf(buffer, BUFFER_SIZE,
        "\n=================================\n"
        "  Number Guessing Game!\n"
        "=================================\n"
        "I'm thinking of a number between\n"
        "%d and %d. Can you guess it?\n"
        "Enter your guess: ", MIN_NUMBER, MAX_NUMBER);
    write(client_fd, buffer, strlen(buffer));

    /* Game loop */
    while (1) {
        memset(buffer, 0, BUFFER_SIZE);
        n = read(client_fd, buffer, BUFFER_SIZE - 1);

        if (n <= 0) {
            printf("Player from %s:%d disconnected.\n",
                   inet_ntoa(client_addr.sin_addr),
                   ntohs(client_addr.sin_port));
            return;
        }

        /* Remove trailing newline/whitespace */
        buffer[strcspn(buffer, "\r\n")] = '\0';

        /* Check for quit */
        if (strcmp(buffer, "quit") == 0 || strcmp(buffer, "exit") == 0) {
            snprintf(buffer, BUFFER_SIZE,
                "Thanks for playing! The number was %d. Goodbye!\n", secret);
            write(client_fd, buffer, strlen(buffer));
            printf("Player from %s:%d quit the game.\n",
                   inet_ntoa(client_addr.sin_addr),
                   ntohs(client_addr.sin_port));
            return;
        }

        /* Parse guess */
        guess = atoi(buffer);
        if (guess < MIN_NUMBER || guess > MAX_NUMBER) {
            snprintf(buffer, BUFFER_SIZE,
                "Please enter a number between %d and %d.\nEnter your guess: ",
                MIN_NUMBER, MAX_NUMBER);
            write(client_fd, buffer, strlen(buffer));
            continue;
        }

        attempts++;

        if (guess < secret) {
            snprintf(buffer, BUFFER_SIZE,
                "Too low! Try again.\nEnter your guess: ");
            write(client_fd, buffer, strlen(buffer));
        } else if (guess > secret) {
            snprintf(buffer, BUFFER_SIZE,
                "Too high! Try again.\nEnter your guess: ");
            write(client_fd, buffer, strlen(buffer));
        } else {
            /* Correct guess! */
            snprintf(buffer, BUFFER_SIZE,
                "\n*** Correct! You guessed it in %d attempt%s! ***\n"
                "Thanks for playing! Goodbye!\n",
                attempts, attempts == 1 ? "" : "s");
            write(client_fd, buffer, strlen(buffer));
            printf("Player from %s:%d won in %d attempts! (number was %d)\n",
                   inet_ntoa(client_addr.sin_addr),
                   ntohs(client_addr.sin_port),
                   attempts, secret);
            return;
        }
    }
}

void sigchld_handler(int sig) {
    /* Reap all zombie children */
    while (waitpid(-1, NULL, WNOHANG) > 0);
}
