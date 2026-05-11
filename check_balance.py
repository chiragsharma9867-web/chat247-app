import sys

def check_balance(filename):
    with open(filename, 'r') as f:
        stack = []
        for line_num, line in enumerate(f, 1):
            for char in line:
                if char == '(':
                    stack.append(('(', line_num))
                elif char == ')':
                    if not stack:
                        print(f"Extra ) at line {line_num}")
                    else:
                        stack.pop()
        
        for char, line_num in stack:
            print(f"Unclosed ( starting at line {line_num}")

if __name__ == "__main__":
    check_balance(sys.argv[1])
