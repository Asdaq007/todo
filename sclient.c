/* sclient.c - Number Guessing Game Client (sockets)
 *
 * Connects to the game server and lets the user play
 * the number guessing game interactively.
 *
 * Compile: gcc -o sclient sclient.c
 * Run:     ./sclient <server_ip> <port>
 * Example: ./sclient cslinux2 9000
 */

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <sys/types.h>
#include <sys/socket.h>
#include <netinet/in.h>
#include <netdb.h>

#define BUFFER_SIZE 512

int main(int argc, char *argv[]) {
    int sock_fd, n;
    struct sockaddr_in server_addr;
    struct hostent *server;
    char buffer[BUFFER_SIZE];
    int port;

    if (argc != 3) {
        fprintf(stderr, "Usage: %s <hostname> <port>\n", argv[0]);
        exit(1);
    }

    port = atoi(argv[2]);

    /* Resolve hostname */
    server = gethostbyname(argv[1]);
    if (server == NULL) {
        fprintf(stderr, "Error: could not resolve host %s\n", argv[1]);
        exit(1);
    }

    /* Create socket */
    sock_fd = socket(AF_INET, SOCK_STREAM, 0);
    if (sock_fd < 0) {
        perror("socket");
        exit(1);
    }

    /* Set up server address */
    memset(&server_addr, 0, sizeof(server_addr));
    server_addr.sin_family = AF_INET;
    memcpy(&server_addr.sin_addr.s_addr, server->h_addr, server->h_length);
    server_addr.sin_port = htons(port);

    /* Connect */
    printf("Connecting to %s:%d...\n", argv[1], port);
    if (connect(sock_fd, (struct sockaddr *)&server_addr, sizeof(server_addr)) < 0) {
        perror("connect");
        close(sock_fd);
        exit(1);
    }
    printf("Connected!\n");

    /* Communication loop */
    while (1) {
        /* Read server message */
        memset(buffer, 0, BUFFER_SIZE);
        n = read(sock_fd, buffer, BUFFER_SIZE - 1);
        if (n <= 0) {
            printf("\nServer closed the connection.\n");
            break;
        }
        printf("%s", buffer);

        /* Check if game is over (server says goodbye) */
        if (strstr(buffer, "Goodbye") != NULL) {
            break;
        }

        /* Get user input */
        memset(buffer, 0, BUFFER_SIZE);
        if (fgets(buffer, BUFFER_SIZE, stdin) == NULL) {
            break;
        }

        /* Send to server */
        n = write(sock_fd, buffer, strlen(buffer));
        if (n < 0) {
            perror("write");
            break;
        }
    }

    close(sock_fd);
    return 0;
}
